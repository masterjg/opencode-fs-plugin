import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { createFileTarget, num, optionalLstat, sandboxLstatOptional } from "../core/fsutil.js";
import type { DeepReadonly } from "../core/readonly.js";
import { FsError } from "../core/errors.js";
import { NO_VALUE } from "../core/absent.js";
import { ONE } from "../core/numbers.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { RunContext } from "../core/types.js";

/** Resolved source entry with its followed or unfollowed stats. */
export interface ResolvedSource {
  readonly stats: Stats | BigIntStats;
  readonly target: ResolvedTarget;
}
/** Copy switches shared by copy operations. */
export interface CopySettings {
  readonly concurrency: number;
  readonly limiter: Limiter;
  readonly noClobber: boolean;
  readonly signal: AbortSignal;
  readonly update: boolean;
}
/** Bounds one filesystem operation. */
export type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;
export interface CopyFlags {
  readonly dereference: boolean;
  readonly preserve: boolean;
  readonly recursive: boolean;
}
export interface Referent {
  dev: number;
  ino: number;
}
export interface Source { dev: number; full: string; ino: number; isDirectory: boolean; isSymlink: boolean; referent: Referent | undefined; requested: string; }
export interface CopyJob {
  readonly destination: ResolvedTarget;
  readonly source: Source;
}
export interface DestinationPlan { readonly directory: boolean; readonly full: string; readonly multiple: boolean; readonly noClobber: boolean; readonly unfollowed: string; }
export interface PermissionEntry { readonly boundary: string; readonly target: ResolvedTarget; }
/**
 * Resolves a source path and its stats.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param dereference - Whether to follow a symlink.
 * @returns The resolved source.
 */
export const resolveSource = async function resolveSource(ctx: DeepReadonly<RunContext>, requested: string, dereference: boolean): Promise<ResolvedSource> {
  const target: ResolvedTarget = dereference
    ? await ctx.sandbox.resolveFollow(requested)
    : await ctx.sandbox.resolveExisting(requested);
  const stats: Stats | BigIntStats = dereference
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
  return { stats, target };
};
/**
 * Resolves a destination directory and enforces the multiple-source rule.
 *
 * @param full - Resolved destination path.
 * @param sourceCount - Number of sources.
 * @returns True when the destination is an existing directory.
 */
export const destinationDirectory = async function destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
  const directory: boolean = ((await optionalLstat(full))?.isDirectory()) ?? false;
  if (sourceCount > ONE && !directory) {
    throw new FsError("Multiple sources require an existing directory destination.", "not-directory");
  }
  return directory;
};
/**
 * Joins a source name under a directory destination.
 *
 * @param destination - Destination directory.
 * @param requested - Requested source path.
 * @returns The joined destination path.
 */
export const joinDestination = function joinDestination(destination: string, requested: string): string {
  return path.join(destination, path.basename(path.resolve(requested)));
};
/**
 * Reports whether stats name one device and inode.
 *
 * @param stats - Stats to inspect.
 * @param dev - Device number.
 * @param ino - Inode number.
 * @returns True when both numbers match.
 */
export const sameInode = function sameInode(stats: DeepReadonly<Stats | BigIntStats>, dev: number, ino: number): boolean {
  return num(stats.dev) === dev && num(stats.ino) === ino;
};
/**
 * Builds the copy switches shared by cp and mv.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param limiter - Shared syscall limiter.
 * @returns Copy switches for a copy call.
 */
export const copySettings = function copySettings(
  ctx: DeepReadonly<RunContext>,
  input: { readonly noClobber?: boolean; readonly update?: boolean },
  limiter: Limiter,
): CopySettings {
  return {
    concurrency: ctx.concurrency,
    limiter,
    noClobber: input.noClobber ?? false,
    signal: ctx.signal,
    update: input.update ?? false,
  };
};
/**
 * Runs a mutation for one target, creating it when requested.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param options - No-follow and no-create switches.
 * @param run - Mutation applied to the prepared target.
 * @returns True when the target existed or was created.
 */
const resolvePreparedTarget = async function resolvePreparedTarget(ctx: DeepReadonly<RunContext>, requested: string, noDereference: boolean): Promise<ResolvedTarget> {
  return noDereference
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveForWrite(requested);
};

const preparedBoundary = function preparedBoundary(ctx: DeepReadonly<RunContext>, target: DeepReadonly<ResolvedTarget>, stats: DeepReadonly<Stats | BigIntStats | undefined>): string {
  const kind: "directory" | "file" = (stats?.isDirectory() ?? false) ? "directory" : "file";
  return ctx.sandbox.boundaryFor(target.full, kind);
};

const createPreparedTarget = async function createPreparedTarget(
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  requested: string,
  noCreate: boolean,
): Promise<Stats | BigIntStats | undefined> {
  if (noCreate) {return NO_VALUE;}
  return await createFileTarget(ctx, target.full, requested);
};

export const withPreparedTarget = async function withPreparedTarget(
  ctx: DeepReadonly<RunContext>,
  requested: string,
  options: { readonly noCreate?: boolean ;readonly noDereference?: boolean; },
  run: (resolvedTarget: DeepReadonly<ResolvedTarget>, resolvedStats: DeepReadonly<Stats | BigIntStats>) => Promise<void>,
): Promise<boolean> {
  const target: ResolvedTarget = await resolvePreparedTarget(ctx, requested, options.noDereference ?? false);
  let stats: Stats | BigIntStats | undefined = await sandboxLstatOptional(ctx, target.full, requested);
  await ctx.permission.assert([{ boundary: preparedBoundary(ctx, target, stats), target }]);
  if (typeof stats === "undefined") {
    stats = await createPreparedTarget(ctx, target, requested, options.noCreate ?? false);
    if (typeof stats === "undefined") {return false;}
  }
  await run(target, stats);
  return true;
};
