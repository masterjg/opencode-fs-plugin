import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { sourcesFrom } from "../core/aliases.js";
import { FsError, errnoCode, fromErrno } from "../core/errors.js";
import { fs } from "../core/runtime.js";
import { copyTree, ensureParent, isSubpath, optionalLstat, symlinkReferent } from "../core/fsutil.js";
import { createLimiter } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import {
  closedObject,
  copySettings,
  destinationDirectory,
  flagField,
  joinDestination,
  mutationTool,
  resolveSource,
  sameInode,
  transferFields,
  type Limiter,
  type ResolvedSource,
} from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; force: TOptional<TBoolean>; noClobber: TOptional<TBoolean>; update: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({
  ...transferFields,
  force: flagField("Overwrite existing destinations (`-f`)."),
  noClobber: flagField("Never overwrite (`-n`)."),
  update: flagField("Move only when the source is newer (`-u`)."),
  verbose: Type.Optional(Type.Boolean({ description: "Report moved paths (`-v`)." })),
});

export const mvTool: ToolSpec<Input> = mutationTool("mv", "Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). " + "Cross-device moves fall back to copy-then-remove.", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  const requestedSources: string[] = sourcesFrom(input);
  if (requestedSources.length === 0) throw new FsError("mv needs sources: [...]", "invalid");
  const sources: SourceEntry[] = [];
  for (const requested of requestedSources) {
    const { target, stats }: ResolvedSource = await resolveSource(ctx, requested, false);
    ctx.sandbox.assertSafeToDelete(target.full);
    sources.push({ requested, target, stats, referent: await symlinkReferent(ctx, requested) });
  }
  const dest: Destination = await resolveDestination(
    ctx,
    input.destination,
    sources.length,
  );
  const jobs: Job[] = buildJobs(
    sources,
    dest.full,
    dest.joinInto,
  );
  await validateJobs(jobs);
  await assertJobAccess(ctx, jobs);

  const limiter: Limiter = createLimiter(ctx.concurrency);
  const run: MoveRun = { ctx, input, limiter };
  const moved: string[] = [];
  for (const job of jobs) {
    const movedNow: boolean = await moveOne(run, job);
    if (movedNow) moved.push(job.requested);
  }

  const report: string = verboseOutput(
    jobs,
    moved,
    input.verbose === true,
  );
  return textResult(report, { moved: moved.length });
});

interface SourceEntry { requested: string; target: ResolvedTarget; stats: Stats | BigIntStats; referent: { dev: number; ino: number } | undefined; }

type Job = SourceEntry & { destination: string; };

interface Destination {
  full: string;
  joinInto: boolean;
}

interface MoveOptions {
  noClobber?: boolean;
  update?: boolean;
}

/** One move together with its context and shared copy limiter. */
interface MoveRun {
  readonly ctx: RunContext;
  readonly input: MoveOptions;
  readonly limiter: Limiter;
}

/**
 * Resolve the destination and decide how jobs join it.
 *
 * @param ctx - Run context.
 * @param destination - Requested destination.
 * @param count - Number of sources.
 * @returns Resolved destination.
 */
async function resolveDestination(ctx: RunContext, destination: string, count: number): Promise<Destination> {
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
  const isDirectory: boolean = await destinationDirectory(destTarget.full, count);
  return { full: destTarget.full, joinInto: isDirectory || count > 1 };
}

/**
 * Pair every source with its destination path.
 *
 * @param sources - Resolved sources.
 * @param destFull - Resolved destination path.
 * @param joinInto - Whether the destination is a directory to join.
 * @returns Planned jobs.
 */
function buildJobs(sources: SourceEntry[], destFull: string, joinInto: boolean): Job[] {
  return sources.map((source: SourceEntry): Job => ({
    ...source,
    destination: joinInto
      ? joinDestination(destFull, source.requested)
      : destFull,
  }));
}

/**
 * Reject self-moves, moves into a subdirectory and referent collisions.
 *
 * @param jobs - Planned jobs.
 * @returns Resolves once every job is valid.
 */
async function validateJobs(jobs: Job[]): Promise<void> {
  for (const job of jobs) {
    if (job.target.full === job.destination) {
      throw new FsError(`"${job.requested}" and destination are the same file.`, "invalid");
    }
    if (job.stats.isDirectory() && isSubpath(job.target.full, job.destination)) {
      throw new FsError(`Cannot move a directory into itself: "${job.requested}".`, "invalid");
    }
    await assertNotReferent(job);
  }
}

/**
 * Reject a source that resolves to the destination file itself.
 *
 * @param job - Planned job.
 * @returns Resolves when the paths differ.
 */
async function assertNotReferent(job: Job): Promise<void> {
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  if (!isSameFile(job.referent, destinationStats)) return;
  throw new FsError(
    `"${job.requested}" refers to the destination file itself.`,
    "invalid",
  );
}

/**
 * Compare a source referent with the destination identity.
 *
 * @param referent - Source referent.
 * @param destinationStats - Destination stats.
 * @returns True when both name the same file.
 */
function isSameFile(
  referent: { dev: number; ino: number } | undefined,
  destinationStats: Stats | BigIntStats | undefined,
): boolean {
  return referent !== undefined &&
    destinationStats !== undefined &&
    sameInode(destinationStats, referent.dev, referent.ino);
}

/**
 * Assert read access to every source and write access to every destination.
 *
 * @param ctx - Run context.
 * @param jobs - Planned jobs.
 * @returns Resolves once the gate passes.
 */
async function assertJobAccess(ctx: RunContext, jobs: Job[]): Promise<void> {
  const entries: { target: ResolvedTarget; boundary: string; }[] = jobs.map((job: Job): { target: ResolvedTarget; boundary: string; } => ({
    target: job.target,
    boundary: job.stats.isDirectory() ? job.target.full : path.dirname(job.target.full),
  }));
  for (const job of jobs) {
    const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(job.destination);
    entries.push({ target, boundary: path.dirname(target.full) });
  }
  await ctx.permission.assert(entries);
}

/**
 * Move one job unless the clobber rules skip it.
 *
 * @param run - Move context.
 * @param job - Planned job.
 * @returns True when the source was moved.
 */
async function moveOne(run: MoveRun, job: Job): Promise<boolean> {
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  if (destinationStats !== undefined) {
    if (run.input.noClobber === true) return false;
    if (run.input.update === true && destinationStats.mtimeMs >= job.stats.mtimeMs) return false;
  }
  await ensureParent(job.destination);
  await transfer(run, job);
  return true;
}

/**
 * Rename one job, falling back to copy-then-remove across devices.
 *
 * @param run - Move context.
 * @param job - Planned job.
 * @returns Resolves once the source is gone.
 */
async function transfer(run: MoveRun, job: Job): Promise<void> {
  try {
    await fs.rename(job.target.full, job.destination);
    return;
  } catch (error: unknown) {
    if (errnoCode(error) !== "EXDEV") throw fromErrno(error);
  }
  await crossDevice(run, job);
}

/**
 * Copy one job and remove the source after a cross-device failure.
 *
 * @param run - Move context.
 * @param job - Planned job.
 * @returns Resolves once the destination is complete and the source removed.
 */
async function crossDevice(run: MoveRun, job: Job): Promise<void> {
  const { ctx, input, limiter } = run;
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  if (destinationStats?.isSymbolicLink() === true) {
    throw new FsError(`Refusing to move across devices onto a symbolic link: "${job.destination}".`, "invalid");
  }
  const skipped: { count: number; } = { count: 0 };
  const copied: number = await copyTree(
    job.target.full,
    job.destination,
    {
      recursive: true,
      dereference: false,
      preserve: true,
      ...copySettings(ctx, input, limiter),
      onSkip: (): void => {
        skipped.count++;
      },
    },
  );
  if (copied === 0) {
    throw new FsError(
      `Cross-device move did not transfer "${job.requested}"; source preserved.`,
      "cross-device",
    );
  }
  if (skipped.count > 0) {
    throw new FsError(
      `Cross-device move left a partial destination at "${job.destination}"; ` +
        `source "${job.requested}" preserved.`,
      "cross-device",
    );
  }
  await fs.rm(job.target.full, { recursive: true, force: true });
}

/**
 * Render the verbose move report.
 *
 * @param jobs - Planned jobs.
 * @param moved - Moved source paths.
 * @param verbose - Whether the report is enabled.
 * @returns Report lines.
 */
function verboseOutput(jobs: Job[], moved: string[], verbose: boolean): string {
  if (!verbose) return "";
  return jobs
    .filter((job: Job): boolean => moved.includes(job.requested))
    .map((job: Job): string => `'${job.requested}' -> '${job.destination}'`)
    .join("\n");
}
