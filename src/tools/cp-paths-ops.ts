import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import { num, optionalLstat } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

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
export interface Source {
  dev: number;
  full: string;
  ino: number;
  isDirectory: boolean;
  isSymlink: boolean;
  referent: Referent | undefined;
  requested: string;
}
export interface CopyJob {
  readonly destination: ResolvedTarget;
  readonly source: Source;
}
export interface DestinationPlan {
  readonly directory: boolean;
  readonly full: string;
  readonly multiple: boolean;
  readonly noClobber: boolean;
  readonly unfollowed: string;
}
export interface PermissionEntry {
  readonly boundary: string;
  readonly target: ResolvedTarget;
}

/**
 * Resolves a source path and its stats.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param dereference - Whether to follow a symlink.
 * @returns The resolved source.
 */
export const resolveSource = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  dereference: boolean,
): Promise<ResolvedSource> => {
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
export const destinationDirectory = async (full: string, sourceCount: number): Promise<boolean> => {
  const directory: boolean = (await optionalLstat(full))?.isDirectory() ?? false;
  if (sourceCount > ONE && !directory) {
    throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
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
export const joinDestination = (destination: string, requested: string): string => path.join(
  destination,
  path.basename(path.resolve(requested)),
);

/**
 * Reports whether stats name one device and inode.
 *
 * @param stats - Stats to inspect.
 * @param dev - Device number.
 * @param ino - Inode number.
 * @returns True when both numbers match.
 */
export const sameInode = (
  stats: DeepReadonly<Stats | BigIntStats>,
  dev: number,
  ino: number,
): boolean => num(stats.dev) === dev && num(stats.ino) === ino;

/**
 * Builds the copy switches shared by cp and mv.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param limiter - Shared syscall limiter.
 * @returns Copy switches for a copy call.
 */
export const copySettings = (
  ctx: DeepReadonly<RunContext>,
  input: { readonly noClobber?: boolean; readonly update?: boolean },
  limiter: Limiter,
): CopySettings => ({
  concurrency: ctx.concurrency,
  limiter,
  noClobber: input.noClobber ?? false,
  signal: ctx.signal,
  update: input.update ?? false,
});
