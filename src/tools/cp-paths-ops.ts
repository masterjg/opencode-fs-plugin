import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import { num, optionalLstat } from '../core/fsutil.js';
import type { Ctx } from '../core/types.js';
import { FsError } from '../core/errors.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';

export interface ResolvedSource {
  readonly stats: Stats | BigIntStats;
  readonly target: ResolvedTarget;
}
type CopySettings = { readonly concurrency: number; readonly limiter: Limiter }
  & { readonly noClobber: boolean; readonly signal: AbortSignal }
  & { readonly update: boolean };
export type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;
export type CopyFlags = { readonly dereference: boolean; readonly preserve: boolean }
  & { readonly recursive: boolean };
export interface Referent {
  dev: number;
  ino: number;
}
export type Source = { dev: number; full: string }
  & { ino: number; isDirectory: boolean }
  & { isSymlink: boolean; referent: Referent | undefined }
  & { requested: string };
export interface CopyJob {
  readonly destination: ResolvedTarget;
  readonly source: Source;
}
export type DestinationPlan = { readonly directory: boolean; readonly full: string }
  & { readonly multiple: boolean; readonly noClobber: boolean }
  & { readonly unfollowed: string };
export interface PermissionEntry {
  readonly boundary: string;
  readonly target: ResolvedTarget;
}
export const resolveSource = async (ctx: Ctx, requested: string, dereference: boolean): Promise<ResolvedSource> => {
  const target: ResolvedTarget = dereference
    ? await ctx.sandbox.resolveFollow(requested)
    : await ctx.sandbox.resolveExisting(requested);
  const stats: Stats | BigIntStats = dereference
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
  return { stats, target };
};
export const destinationDirectory = async (full: string, sourceCount: number): Promise<boolean> => {
  const directory: boolean = (await optionalLstat(full))?.isDirectory() ?? false;
  if (sourceCount > ONE && !directory) {
    throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
  }
  return directory;
};
export const joinDestination = (destination: string, requested: string): string => path.join(
  destination,
  path.basename(path.resolve(requested)),
);
export const sameInode = (
  stats: Ro<Stats | BigIntStats>,
  dev: number,
  ino: number,
): boolean => num(stats.dev) === dev && num(stats.ino) === ino;
export const copySettings = (
  ctx: Ctx,
  input: { readonly noClobber?: boolean; readonly update?: boolean },
  limiter: Limiter,
): CopySettings => ({
  ...{ concurrency: ctx.concurrency, limiter },
  ...{ noClobber: input.noClobber ?? false, signal: ctx.signal },
  ...{ update: input.update ?? false },
});
