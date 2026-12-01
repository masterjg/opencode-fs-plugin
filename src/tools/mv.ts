/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { sourcesFrom } from "../core/aliases.js";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { copyTree, ensureParent, isSubpath, num } from "../core/fsutil.js";
import { createLimiter } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; force: TOptional<TBoolean>; noClobber: TOptional<TBoolean>; update: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    sources: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    source: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `sources`." })),
    destination: Type.String({ minLength: 1 }),
    force: Type.Optional(Type.Boolean({ description: "Overwrite existing destinations (`-f`)." })),
    noClobber: Type.Optional(Type.Boolean({ description: "Never overwrite (`-n`)." })),
    update: Type.Optional(Type.Boolean({ description: "Move only when the source is newer (`-u`)." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report moved paths (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const mvTool: ToolSpec<Input> = {
  name: "mv",
  description:
    "Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). " +
    "Cross-device moves fall back to copy-then-remove.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { force?: boolean; verbose?: boolean; sources?: string[]; source?: string; noClobber?: boolean; update?: boolean; destination: string; }): Promise<ToolResult> {
    const requestedSources: string[] = sourcesFrom(input);
    if (requestedSources.length === 0) throw new FsError("mv needs sources: [...]", "invalid");
    const sources: SourceEntry[] = await resolveSources(ctx, requestedSources);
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
    const moved: string[] = [];
    for (const job of jobs) {
      const movedNow: boolean = await moveOne(
        ctx,
        job,
        input,
        limiter,
      );
      if (movedNow) moved.push(job.requested);
    }

    const report: string = verboseOutput(
      jobs,
      moved,
      input.verbose === true,
    );
    return textResult(report, { moved: moved.length });
  },
};

interface SourceEntry {
  requested: string;
  target: ResolvedTarget;
  stats: Stats | BigIntStats;
  referent: { dev: number; ino: number } | undefined;
}

interface Job extends SourceEntry {
  destination: string;
}

interface Destination {
  full: string;
  joinInto: boolean;
}

interface MoveOptions {
  noClobber?: boolean;
  update?: boolean;
}

type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Resolve and stat every requested source.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} requestedSources - Requested source paths.
 * @returns {Promise<SourceEntry[]>} Resolved sources.
 */
async function resolveSources(ctx: RunContext, requestedSources: string[]): Promise<SourceEntry[]> {
  const sources: SourceEntry[] = [];
  for (const requested of requestedSources) {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    sources.push({
      requested,
      target,
      stats,
      referent: await symlinkReferent(
        ctx,
        requested,
        stats,
      ),
    });
  }
  return sources;
}

/**
 * Identify the referent of a source symlink.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested source path.
 * @param {Stats | BigIntStats} stats - Source stats.
 * @returns {Promise<{ dev: number; ino: number } | undefined>} Referent identity, if any.
 */
async function symlinkReferent(
  ctx: RunContext,
  requested: string,
  stats: Stats | BigIntStats,
): Promise<{ dev: number; ino: number } | undefined> {
  if (!stats.isSymbolicLink()) return undefined;
  try {
    const followed: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const referentStats: Stats | BigIntStats = await ctx.sandbox.stat(followed.full, requested);
    return { dev: num(referentStats.dev), ino: num(referentStats.ino) };
  } catch (error: unknown) {
    /* v8 ignore next */
    if (!(error instanceof FsError) || error.code !== "not-found") throw error;
    return undefined;
  }
}

/**
 * Resolve the destination and decide how jobs join it.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} destination - Requested destination.
 * @param {number} count - Number of sources.
 * @returns {Promise<Destination>} Resolved destination.
 */
async function resolveDestination(ctx: RunContext, destination: string, count: number): Promise<Destination> {
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
  const isDirectory: boolean = await destDirectory(destTarget.full);
  if (count > 1 && !isDirectory) {
    throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
  }
  return { full: destTarget.full, joinInto: isDirectory || count > 1 };
}

/**
 * Check whether the destination is an existing directory.
 *
 * @param {string} full - Destination path.
 * @returns {Promise<boolean>} True for an existing directory.
 */
async function destDirectory(full: string): Promise<boolean> {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    /* v8 ignore next 2 */
    if (!isMissing(error)) throw fromErrno(error, "access");
    return false;
  }
}

/**
 * Pair every source with its destination path.
 *
 * @param {SourceEntry[]} sources - Resolved sources.
 * @param {string} destFull - Resolved destination path.
 * @param {boolean} joinInto - Whether the destination is a directory to join.
 * @returns {Job[]} Planned jobs.
 */
function buildJobs(sources: SourceEntry[], destFull: string, joinInto: boolean): Job[] {
  return sources.map((source: SourceEntry): Job => ({
    ...source,
    destination: joinInto
      ? path.join(destFull, path.basename(path.resolve(source.requested)))
      : destFull,
  }));
}

/**
 * Reject self-moves, moves into a subdirectory and referent collisions.
 *
 * @param {Job[]} jobs - Planned jobs.
 * @returns {Promise<void>} Resolves once every job is valid.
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
 * @param {Job} job - Planned job.
 * @returns {Promise<void>} Resolves when the paths differ.
 */
async function assertNotReferent(job: Job): Promise<void> {
  const destinationStats: Stats | BigIntStats | undefined = await lstatOptional(job.destination);
  if (!isSameFile(job.referent, destinationStats)) return;
  throw new FsError(
    `"${job.requested}" refers to the destination file itself.`,
    "invalid",
  );
}

/**
 * Compare a source referent with the destination identity.
 *
 * @param {{ dev: number; ino: number } | undefined} referent - Source referent.
 * @param {Stats | BigIntStats | undefined} destinationStats - Destination stats.
 * @returns {boolean} True when both name the same file.
 */
function isSameFile(
  referent: { dev: number; ino: number } | undefined,
  destinationStats: Stats | BigIntStats | undefined,
): boolean {
  if (referent === undefined || destinationStats === undefined) return false;
  return referent.dev === num(destinationStats.dev) && referent.ino === num(destinationStats.ino);
}

/**
 * Assert read access to every source and write access to every destination.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Job[]} jobs - Planned jobs.
 * @returns {Promise<void>} Resolves once the gate passes.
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
 * @param {RunContext} ctx - Run context.
 * @param {Job} job - Planned job.
 * @param {MoveOptions} input - Tool input.
 * @param {Limiter} limiter - Copy concurrency limiter.
 * @returns {Promise<boolean>} True when the source was moved.
 */
async function moveOne(
  ctx: RunContext,
  job: Job,
  input: MoveOptions,
  limiter: Limiter,
): Promise<boolean> {
  if (await shouldSkip(job, input)) return false;
  await ensureParent(job.destination);
  await transfer(
    ctx,
    job,
    input,
    limiter,
  );
  return true;
}

/**
 * Apply the `-n` and `-u` skip rules.
 *
 * @param {Job} job - Planned job.
 * @param {MoveOptions} input - Tool input.
 * @returns {Promise<boolean>} True when the job must be skipped.
 */
async function shouldSkip(job: Job, input: MoveOptions): Promise<boolean> {
  if (!(await exists(job.destination))) return false;
  if (input.noClobber === true) return true;
  if (input.update !== true) return false;
  const destStats: Stats = await fs.lstat(job.destination);
  /* v8 ignore next */
  return destStats.mtimeMs >= job.stats.mtimeMs;
}

/**
 * Rename one job, falling back to copy-then-remove across devices.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Job} job - Planned job.
 * @param {MoveOptions} input - Tool input.
 * @param {Limiter} limiter - Copy concurrency limiter.
 * @returns {Promise<void>} Resolves once the source is gone.
 */
async function transfer(
  ctx: RunContext,
  job: Job,
  input: MoveOptions,
  limiter: Limiter,
): Promise<void> {
  try {
    await fs.rename(job.target.full, job.destination);
    return;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code !== "EXDEV") throw fromErrno(error);
  }
  await crossDevice(
    ctx,
    job,
    input,
    limiter,
  );
}

/**
 * Copy one job and remove the source after a cross-device failure.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Job} job - Planned job.
 * @param {MoveOptions} input - Tool input.
 * @param {Limiter} limiter - Copy concurrency limiter.
 * @returns {Promise<void>} Resolves once the destination is complete and the source removed.
 */
async function crossDevice(
  ctx: RunContext,
  job: Job,
  input: MoveOptions,
  limiter: Limiter,
): Promise<void> {
  const destinationStats: Stats | BigIntStats | undefined = await lstatOptional(job.destination);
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
      noClobber: input.noClobber === true,
      update: input.update === true,
      signal: ctx.signal,
      concurrency: ctx.concurrency,
      limiter,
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
 * @param {Job[]} jobs - Planned jobs.
 * @param {string[]} moved - Moved source paths.
 * @param {boolean} verbose - Whether the report is enabled.
 * @returns {string} Report lines.
 */
function verboseOutput(jobs: Job[], moved: string[], verbose: boolean): string {
  if (!verbose) return "";
  return jobs
    .filter((job: Job): boolean => moved.includes(job.requested))
    .map((job: Job): string => `'${job.requested}' -> '${job.destination}'`)
    .join("\n");
}

async function exists(target: string): Promise<boolean> {
  return (await lstatOptional(target)) !== undefined;
}

async function lstatOptional(target: string): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await fs.lstat(target);
  } catch (error: unknown) {
    /* v8 ignore next */
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}
