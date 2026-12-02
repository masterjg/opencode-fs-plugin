import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TProperties, TSchema, TString } from "@sinclair/typebox";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { sourcesFrom } from "../core/aliases.js";
import { FsError } from "../core/errors.js";
import {
  copyTree,
  createFileTarget,
  isSubpath,
  num,
  optionalLstat,
  sandboxLstatOptional,
  symlinkReferent,
} from "../core/fsutil.js";
import { createLimiter, mapLimit } from "../core/parallel.js";
import { outputBoundary, resolveOutputTarget } from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

// Schema field and read-only spec builders. Exporting aliases keeps the
// public names stable while sharing one declaration block.
const builders = {
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
  int: (description: string, minimum: number, maximum?: number): TOptional<TInteger> => Type.Optional(
    Type.Integer(maximum === undefined ? { minimum, description } : { minimum, maximum, description }),
  ),
  closed: <T extends TProperties>(properties: T): TObject<T> => Type.Object(properties, { additionalProperties: false }),
  read: <I>(name: string, description: string, schema: TSchema, run: ToolSpec<I>["run"]): ToolSpec<I> => ({ name, description, schema, pipeable: false, mutates: false, run }),
};

export const flagField = builders.bool, stringField = builders.string, intField = builders.int, closedObject = builders.closed, readTool = builders.read;

/**
 * Builds a tool spec that mutates the filesystem.
 *
 * @param name - Tool name.
 * @param description - Tool description.
 * @param schema - Input schema.
 * @param run - Tool implementation.
 * @param mutates - Whether the tool mutates the filesystem.
 * @returns The tool spec.
 */
export const mutationTool = <I>(name: string, description: string, schema: TSchema, run: ToolSpec<I>["run"], mutates: boolean = true): ToolSpec<I> => ({
  name,
  description,
  schema,
  pipeable: false,
  mutates,
  run,
});

/** Source and destination fields shared by cp and mv. */
export const transferFields = {
  sources: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
  source: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `sources`." })),
  destination: Type.String({ minLength: 1 }),
};

/** Overwrite field for cp. */
const overwriteField: TOptional<TBoolean> = flagField("Overwrite existing destinations (`-f`).");

type Input = Static<typeof Schema>;

const Schema: TObject<{ sources: TOptional<TArray<TString>>; source: TOptional<TString>; destination: TString; recursive: TOptional<TBoolean>; archive: TOptional<TBoolean>; force: TOptional<TBoolean>; noClobber: TOptional<TBoolean>; update: TOptional<TBoolean>; preserve: TOptional<TBoolean>; dereference: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({
  ...transferFields,
  recursive: Type.Optional(Type.Boolean({ description: "Copy directories recursively (`-r`, `-R`)." })),
  archive: flagField("Archive mode (`-a`): recursive, preserve, keep symlinks."),
  force: overwriteField,
  noClobber: flagField("Never overwrite existing files (`-n`)."),
  update: flagField("Copy only when the source is newer (`-u`)."),
  preserve: Type.Optional(Type.Boolean({ description: "Preserve mode and timestamps (`-p`)." })),
  dereference: flagField("Follow source symlinks (`-L`); default true."),
  verbose: Type.Optional(
    Type.Boolean({ description: "Report copied paths (`-v`)." }),
  ),
});

/** Resolved source entry with its followed or unfollowed stats. */
export interface ResolvedSource {
  readonly target: ResolvedTarget;
  readonly stats: Stats | BigIntStats;
}

/** Copy switches shared by copy operations. */
interface CopySettings {
  readonly noClobber: boolean;
  readonly update: boolean;
  readonly signal: AbortSignal;
  readonly concurrency: number;
  readonly limiter: Limiter;
}

/** Bounds one filesystem operation. */
export type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

interface CopyFlags {
  readonly recursive: boolean;
  readonly dereference: boolean;
  readonly preserve: boolean;
}

interface Referent {
  dev: number;
  ino: number;
}

interface Source { requested: string; full: string; isDirectory: boolean; isSymlink: boolean; dev: number; ino: number; referent: Referent | undefined; }

interface CopyJob {
  readonly source: Source;
  readonly destination: ResolvedTarget;
}

interface DestinationPlan { readonly full: string; readonly unfollowed: string; readonly directory: boolean; readonly multiple: boolean; readonly noClobber: boolean; }

interface PermissionEntry { readonly target: ResolvedTarget; readonly boundary: string; }

export const cpTool: ToolSpec<Input> = mutationTool("cp", "Copy files and directories with Linux `cp` semantics (`-r`, `-a`, `-f`, `-n`, `-u`, " + "`-p`, `-L`, `-v`). Multiple sources require a directory destination.", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  const flags: CopyFlags = copyFlags(input);
  const requestedSources: string[] = sourcesFrom(input);
  if (requestedSources.length === 0) throw new FsError("cp needs sources: [...]", "invalid");
  const sources: Source[] = [];
  for (const requested of requestedSources) sources.push(await sourceFor(ctx, { requested, flags }));
  const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
  const directory: boolean = await destinationDirectory(destinationTarget.full, sources.length);
  const plan: DestinationPlan = {
    full: destinationTarget.full,
    unfollowed: unfollowedTarget.full,
    directory,
    multiple: sources.length > 1,
    noClobber: input.noClobber === true,
  };
  const jobs: CopyJob[] = await mapLimit<Source, CopyJob>(
    sources,
    ctx.concurrency,
    async (source: Source) : Promise<CopyJob> => {
      const unfollowed: boolean = plan.noClobber || source.isSymlink;
      const candidate: string = plan.directory || plan.multiple
        ? joinDestination(plan.full, source.requested)
        : unfollowed
          ? plan.unfollowed
          : plan.full;
      const destination: ResolvedTarget = unfollowed
        ? await ctx.sandbox.resolveForCreate(candidate)
        : await ctx.sandbox.resolveForWrite(candidate);
      return { source, destination };
    },
    ctx.signal,
  );
  await assertJobsSafe(jobs);

  await ctx.permission.assert(await permissionEntries(
    ctx,
    sources,
    jobs,
    flags.dereference,
  ));

  const limiter: Limiter = createLimiter(ctx.concurrency);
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
        ...copySettings(ctx, input, limiter),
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
});

/**
 * Resolves a source path and its stats.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param dereference - Whether to follow a symlink.
 * @returns The resolved source.
 */
export async function resolveSource(ctx: RunContext, requested: string, dereference: boolean): Promise<ResolvedSource> {
  const target: ResolvedTarget = dereference
    ? await ctx.sandbox.resolveFollow(requested)
    : await ctx.sandbox.resolveExisting(requested);
  const stats: Stats | BigIntStats = dereference
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
  return { target, stats };
}

/**
 * Resolves a destination directory and enforces the multiple-source rule.
 *
 * @param full - Resolved destination path.
 * @param sourceCount - Number of sources.
 * @returns True when the destination is an existing directory.
 */
export async function destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
  const directory: boolean = (await optionalLstat(full))?.isDirectory() === true;
  if (sourceCount > 1 && !directory) {
    throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
  }
  return directory;
}

/**
 * Joins a source name under a directory destination.
 *
 * @param destination - Destination directory.
 * @param requested - Requested source path.
 * @returns The joined destination path.
 */
export function joinDestination(destination: string, requested: string): string {
  return path.join(destination, path.basename(path.resolve(requested)));
}

/**
 * Reports whether stats name one device and inode.
 *
 * @param stats - Stats to inspect.
 * @param dev - Device number.
 * @param ino - Inode number.
 * @returns True when both numbers match.
 */
export function sameInode(stats: Stats | BigIntStats, dev: number, ino: number): boolean {
  return num(stats.dev) === dev && num(stats.ino) === ino;
}

/**
 * Builds the copy switches shared by cp and mv.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param limiter - Shared syscall limiter.
 * @returns Copy switches for a copy call.
 */
export function copySettings(
  ctx: RunContext,
  input: { readonly noClobber?: boolean; readonly update?: boolean },
  limiter: Limiter,
): CopySettings {
  return {
    noClobber: input.noClobber === true,
    update: input.update === true,
    signal: ctx.signal,
    concurrency: ctx.concurrency,
    limiter,
  };
}

/**
 * Runs a mutation for one target, creating it when requested.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param options - No-follow and no-create switches.
 * @param run - Mutation applied to the prepared target.
 * @returns True when the target existed or was created.
 */
export async function withPreparedTarget(
  ctx: RunContext,
  requested: string,
  options: { readonly noDereference?: boolean; readonly noCreate?: boolean },
  run: (target: ResolvedTarget, stats: Stats | BigIntStats) => Promise<void>,
): Promise<boolean> {
  const target: ResolvedTarget = options.noDereference === true
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveForWrite(requested);
  let stats: Stats | BigIntStats | undefined = await sandboxLstatOptional(
    ctx,
    target.full,
    requested,
  );
  await ctx.permission.assert([{
    target,
    boundary: ctx.sandbox.boundaryFor(target.full, stats?.isDirectory() === true ? "directory" : "file"),
  }]);
  if (stats === undefined) {
    if (options.noCreate === true) return false;
    stats = await createFileTarget(
      ctx,
      target.full,
      requested,
    );
  }
  await run(target, stats);
  return true;
}

/**
 * Collects the paths whose mutation reported a change.
 *
 * @param paths - Requested paths.
 * @param change - Per-path mutation.
 * @returns Changed paths in request order.
 */
export async function changedPaths(
  paths: readonly string[],
  change: (requested: string) => Promise<boolean>,
): Promise<string[]> {
  const changed: string[] = [];
  for (const requested of paths) {
    if (await change(requested)) changed.push(requested);
  }
  return changed;
}

/**
 * Resolves a followed path and gates its permission boundary.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param directoryBoundary - True for a containing-directory boundary.
 * @returns The canonical path.
 */
export async function resolveFollowedPath(ctx: RunContext, requested: string, directoryBoundary: boolean): Promise<string> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{
    target,
    boundary: directoryBoundary ? outputBoundary(target.full) : target.full,
  }]);
  return target.full;
}

/**
 * Resolves an output path and gates its containing-directory boundary.
 *
 * @param ctx - Run context.
 * @param requested - Requested output path.
 * @returns The canonical path.
 */
export async function resolveOutputPath(ctx: RunContext, requested: string): Promise<string> {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, requested);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
  return target.full;
}

/**
 * @param input -
 * @returns
 */
function copyFlags(input: Input): CopyFlags {
  const archive: boolean = input.archive === true;
  return {
    recursive: archive || input.recursive === true,
    dereference: !archive && input.dereference !== false,
    preserve: archive || input.preserve === true,
  };
}

/**
 * @param ctx -
 * @param request -
 * @returns
 */
async function sourceFor(ctx: RunContext, request: { readonly requested: string; readonly flags: CopyFlags }): Promise<Source> {
  const { requested, flags } = request;
  const { target, stats }: ResolvedSource = await resolveSource(ctx, requested, flags.dereference);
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
 * @param jobs -
 * @returns
 */
async function assertJobsSafe(jobs: readonly CopyJob[]): Promise<void> {
  for (const job of jobs) {
    assertNotSelf(job);
    const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination.full);
    const referent: Referent | undefined = job.source.referent;
    const sameFile: boolean = destinationStats !== undefined && sameInode(
      destinationStats,
      job.source.dev,
      job.source.ino,
    );
    if (sameFile) {
      throw new FsError(`"${job.source.requested}" and destination are the same file.`, "invalid");
    }
    const sameReferent: boolean = referent !== undefined &&
      destinationStats !== undefined &&
      sameInode(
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
}

/**
 * @param job -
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
 * @param ctx -
 * @param sources -
 * @param jobs -
 * @param dereference -
 * @returns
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
 * @param jobs -
 * @param input -
 * @returns
 */
function verboseReport(jobs: readonly CopyJob[], input: Input): string {
  if (input.verbose !== true) return "";
  return jobs.map((job: CopyJob) : string => `'${job.source.requested}' -> '${job.destination.full}'`).join("\n");
}
