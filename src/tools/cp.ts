import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { sourcesFrom } from "../core/aliases.js";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { copyTree, isSubpath, num } from "../core/fsutil.js";
import { createLimiter, mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; recursive: TOptional<TBoolean>; archive: TOptional<TBoolean>; force: TOptional<TBoolean>; noClobber: TOptional<TBoolean>; update: TOptional<TBoolean>; preserve: TOptional<TBoolean>; dereference: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    sources: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    source: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `sources`." })),
    destination: Type.String({ minLength: 1 }),
    recursive: Type.Optional(Type.Boolean({ description: "Copy directories recursively (`-r`, `-R`)." })),
    archive: Type.Optional(Type.Boolean({ description: "Archive mode (`-a`): recursive, preserve, keep symlinks." })),
    force: Type.Optional(Type.Boolean({ description: "Overwrite existing destinations (`-f`)." })),
    noClobber: Type.Optional(Type.Boolean({ description: "Never overwrite existing files (`-n`)." })),
    update: Type.Optional(Type.Boolean({ description: "Copy only when the source is newer (`-u`)." })),
    preserve: Type.Optional(Type.Boolean({ description: "Preserve mode and timestamps (`-p`)." })),
    dereference: Type.Optional(Type.Boolean({ description: "Follow source symlinks (`-L`); default true." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report copied paths (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface CpOptions {
  readonly recursive?: boolean;
  readonly force?: boolean;
  readonly archive?: boolean;
  readonly verbose?: boolean;
  readonly sources?: string[];
  readonly source?: string;
  readonly noClobber?: boolean;
  readonly update?: boolean;
  readonly preserve?: boolean;
  readonly dereference?: boolean;
  readonly destination: string;
}

interface CopyFlags {
  readonly recursive: boolean;
  readonly dereference: boolean;
  readonly preserve: boolean;
}

interface Referent {
  dev: number;
  ino: number;
}

interface Source {
  requested: string;
  full: string;
  isDirectory: boolean;
  isSymlink: boolean;
  dev: number;
  ino: number;
  referent: Referent | undefined;
}

interface CopyJob {
  readonly source: Source;
  readonly destination: ResolvedTarget;
}

interface DestinationPlan {
  readonly full: string;
  readonly unfollowed: string;
  readonly directory: boolean;
  readonly multiple: boolean;
  readonly noClobber: boolean;
}

interface PermissionEntry {
  readonly target: ResolvedTarget;
  readonly boundary: string;
}

export const cpTool: ToolSpec<Input> = {
  name: "cp",
  description:
    "Copy files and directories with Linux `cp` semantics (`-r`, `-a`, `-f`, `-n`, `-u`, " +
    "`-p`, `-L`, `-v`). Multiple sources require a directory destination.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { recursive?: boolean; force?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }) : Promise<ToolResult> {
    const flags: CopyFlags = copyFlags(input);
    const requestedSources: string[] = sourcesFrom(input);
    if (requestedSources.length === 0) throw new FsError("cp needs sources: [...]", "invalid");
    const sources: Source[] = await collectSources(
      ctx,
      requestedSources,
      flags,
    );
    const plan: DestinationPlan = await destinationPlan(
      ctx,
      input,
      sources.length,
    );
    const jobs: CopyJob[] = await mapLimit(
      sources,
      ctx.concurrency,
      (source: Source) : Promise<CopyJob> => planJob(
        ctx,
        source,
        plan,
      ),
      ctx.signal,
    );
    await assertJobsSafe(jobs);

    await ctx.permission.assert(await permissionEntries(
      ctx,
      sources,
      jobs,
      flags.dereference,
    ));

    const limiter: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(ctx.concurrency);
    const copied: number[] = await mapLimit(
      jobs,
      ctx.concurrency,
      (job: CopyJob) : Promise<number> => copyTree(
        job.source.full,
        job.destination.full,
        {
          recursive: flags.recursive,
          dereference: flags.dereference,
          preserve: flags.preserve,
          noClobber: input.noClobber === true,
          update: input.update === true,
          signal: ctx.signal,
          concurrency: ctx.concurrency,
          limiter,
        },
      ),
      ctx.signal,
    );
    const total: number = copied.reduce((sum: number, value: number) : number => sum + value, 0);
    return textResult(verboseReport(jobs, input), {
      copied: total,
      jobs: jobs.length,
      force: input.force === true,
    });
  },
};

/**
 * @param {CpOptions} input
 * @returns {CopyFlags}
 */
function copyFlags(input: CpOptions): CopyFlags {
  const archive: boolean = input.archive === true;
  return {
    recursive: archive || input.recursive === true,
    dereference: !archive && input.dereference !== false,
    preserve: archive || input.preserve === true,
  };
}

/**
 * @param {RunContext} ctx
 * @param {readonly string[]} requestedSources
 * @param {CopyFlags} flags
 * @returns {Promise<Source[]>}
 */
async function collectSources(ctx: RunContext, requestedSources: readonly string[], flags: CopyFlags): Promise<Source[]> {
  const sources: Source[] = [];
  for (const requested of requestedSources) {
    sources.push(await sourceFor(
      ctx,
      requested,
      flags,
    ));
  }
  return sources;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {CopyFlags} flags
 * @returns {Promise<Source>}
 */
async function sourceFor(ctx: RunContext, requested: string, flags: CopyFlags): Promise<Source> {
  const target: ResolvedTarget = flags.dereference
    ? await ctx.sandbox.resolveFollow(requested)
    : await ctx.sandbox.resolveExisting(requested);
  const stats: Stats | BigIntStats = await sourceStats(
    ctx,
    target,
    requested,
    flags.dereference,
  );
  if (stats.isDirectory() && !flags.recursive) {
    throw new FsError(`"${requested}" is a directory; recursive is required.`, "not-file");
  }
  const isSymlink: boolean = !flags.dereference && stats.isSymbolicLink();
  const referent: Referent | undefined = isSymlink
    ? await symlinkReferent(ctx, requested)
    : undefined;
  return {
    requested,
    full: target.full,
    isDirectory: stats.isDirectory(),
    isSymlink,
    dev: num(stats.dev),
    ino: num(stats.ino),
    referent,
  };
}

/**
 * @param {RunContext} ctx
 * @param {ResolvedTarget} target
 * @param {string} requested
 * @param {boolean} dereference
 * @returns {Promise<Stats | BigIntStats>}
 */
async function sourceStats(ctx: RunContext, target: ResolvedTarget, requested: string, dereference: boolean): Promise<Stats | BigIntStats> {
  return dereference
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @returns {Promise<Referent | undefined>}
 */
async function symlinkReferent(ctx: RunContext, requested: string): Promise<Referent | undefined> {
  try {
    const followed: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const referentStats: Stats | BigIntStats = await ctx.sandbox.stat(followed.full, requested);
    return { dev: num(referentStats.dev), ino: num(referentStats.ino) };
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== "not-found") throw error;
    return undefined;
  }
}

/**
 * @param {RunContext} ctx
 * @param {CpOptions} input
 * @param {number} sourceCount
 * @returns {Promise<DestinationPlan>}
 */
async function destinationPlan(ctx: RunContext, input: CpOptions, sourceCount: number): Promise<DestinationPlan> {
  const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
  const directory: boolean = await destinationIsDirectory(destinationTarget.full);
  if (sourceCount > 1 && !directory) {
    throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
  }
  return {
    full: destinationTarget.full,
    unfollowed: unfollowedTarget.full,
    directory,
    multiple: sourceCount > 1,
    noClobber: input.noClobber === true,
  };
}

/**
 * @param {string} full
 * @returns {Promise<boolean>}
 */
async function destinationIsDirectory(full: string): Promise<boolean> {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return false;
  }
}

/**
 * @param {RunContext} ctx
 * @param {Source} source
 * @param {DestinationPlan} plan
 * @returns {Promise<CopyJob>}
 */
async function planJob(ctx: RunContext, source: Source, plan: DestinationPlan): Promise<CopyJob> {
  const unfollowed: boolean = plan.noClobber || source.isSymlink;
  const candidate: string = plan.directory || plan.multiple
    ? path.join(plan.full, path.basename(path.resolve(source.requested)))
    : unfollowed
      ? plan.unfollowed
      : plan.full;
  const destination: ResolvedTarget = unfollowed
    ? await ctx.sandbox.resolveForCreate(candidate)
    : await ctx.sandbox.resolveForWrite(candidate);
  return { source, destination };
}

/**
 * @param {readonly CopyJob[]} jobs
 * @returns {Promise<void>}
 */
async function assertJobsSafe(jobs: readonly CopyJob[]): Promise<void> {
  for (const job of jobs) {
    assertNotSelf(job);
    await assertDistinctInode(job);
  }
}

/**
 * @param {CopyJob} job
 */
function assertNotSelf(job: CopyJob): void {
  if (job.source.full === job.destination.full) {
    throw new FsError(`"${job.source.requested}" and destination are the same file.`, "invalid");
  }
  if (job.source.isDirectory && isSubpath(job.source.full, job.destination.full)) {
    throw new FsError(`Cannot copy a directory into itself: "${job.source.requested}".`, "invalid");
  }
}

/**
 * @param {CopyJob} job
 * @returns {Promise<void>}
 */
async function assertDistinctInode(job: CopyJob): Promise<void> {
  const destinationStats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await existingStats(job.destination.full);
  const referent: Referent | undefined = job.source.referent;
  const sameFile: boolean = destinationStats !== undefined && matchesInode(
    destinationStats,
    job.source.dev,
    job.source.ino,
  );
  if (sameFile) {
    throw new FsError(`"${job.source.requested}" and destination are the same file.`, "invalid");
  }
  const sameReferent: boolean = referent !== undefined &&
    destinationStats !== undefined &&
    matchesInode(
      destinationStats,
      referent.dev,
      referent.ino,
    );
  if (sameReferent) {
    throw new FsError(
      `"${job.source.requested}" refers to the destination file itself.`,
      "invalid",
    );
  }
}

/**
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @param {number} dev
 * @param {number} ino
 * @returns {boolean}
 */
function matchesInode(stats: Awaited<ReturnType<typeof fs.lstat>>, dev: number, ino: number): boolean {
  return num(stats.dev) === dev && num(stats.ino) === ino;
}

/**
 * @param {string} full
 * @returns {Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined>}
 */
async function existingStats(full: string): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await fs.lstat(full);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

/**
 * @param {RunContext} ctx
 * @param {readonly Source[]} sources
 * @param {readonly CopyJob[]} jobs
 * @param {boolean} dereference
 * @returns {Promise<PermissionEntry[]>}
 */
async function permissionEntries(ctx: RunContext, sources: readonly Source[], jobs: readonly CopyJob[], dereference: boolean): Promise<PermissionEntry[]> {
  const entries: PermissionEntry[] = [];
  for (const source of sources) {
    const target: ResolvedTarget = dereference
      ? await ctx.sandbox.resolveFollow(source.requested)
      : await ctx.sandbox.resolveExisting(source.requested);
    entries.push({
      target,
      boundary: source.isDirectory ? target.full : path.dirname(target.full),
    });
  }
  for (const job of jobs) {
    entries.push({ target: job.destination, boundary: path.dirname(job.destination.full) });
  }
  return entries;
}

/**
 * @param {readonly CopyJob[]} jobs
 * @param {CpOptions} input
 * @returns {string}
 */
function verboseReport(jobs: readonly CopyJob[], input: CpOptions): string {
  if (input.verbose !== true) return "";
  return jobs.map((job: CopyJob) : string => `'${job.source.requested}' -> '${job.destination.full}'`).join("\n");
}
