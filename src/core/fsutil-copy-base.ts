import type { BigIntStats, Stats } from 'node:fs';
import { type FileStats, optionalLstat } from './fsutil-core.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import type { Ro } from './readonly.js';
export type CopyLimiter = <T>(fn: () => Promise<T>) => Promise<T>;
type CopySwitches = { readonly dereference?: boolean; readonly preserve?: boolean }
  & { readonly recursive?: boolean };
interface CopyReplace {
  readonly noClobber?: boolean;
  readonly update?: boolean;
}
export interface CopyOptions extends CopySwitches, CopyReplace {
  readonly concurrency: number;
  readonly limiter?: CopyLimiter;
  readonly onSkip?: () => void;
  readonly signal?: AbortSignal;
}
export const sourceStats = async (
  src: string,
  { dereference }: Ro<CopyOptions>,
  limit: CopyLimiter,
): Promise<Stats> => await limit(async (): Promise<Stats> => {
  if (dereference ?? true) {
    return await fs.stat(src);
  }
  return await fs.lstat(src);
});
export type SkipRequest = Readonly<{
  dest: string;
  limit: CopyLimiter;
  options: CopyOptions;
  stats: Ro<Stats>;
}>;
export type LinkJob = Readonly<{
  dest: Extract<Exclude<Extract<string, unknown>, never>, unknown>;
  limit: CopyLimiter;
  options: CopyOptions;
  src: string;
}>;
export const assertNotSymlink = (dest: string, existing: Ro<Stats | BigIntStats | undefined>): void => {
  if (existing?.isSymbolicLink() ?? false) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, 'invalid');
  }
};
export type CopyRun = Readonly<{ limit: CopyLimiter; options: CopyOptions }>;
export type FileJob = CopyRun & Readonly<{ dest: string; stats: Ro<Stats> }>;
export const skipNoClobber = (options: Ro<CopyOptions>, existing: Ro<Stats | BigIntStats | undefined>): boolean => {
  if (!(options.noClobber ?? false) || typeof existing === 'undefined') {
    return false;
  }
  options.onSkip?.();
  return true;
};
export const isLinkCopy = (
  stats: Readonly<Ro<Stats>>,
  options: Ro<CopyOptions>,
): boolean => stats.isSymbolicLink() && !(options.dereference ?? true);
export const lstatOptional = async (
  dest: string,
  limit: CopyLimiter,
): Promise<FileStats | undefined> => await limit(async (): Promise<FileStats | undefined> => await optionalLstat(dest));
export const shouldSkipExisting = async (
  request: Ro<SkipRequest>,
): Exclude<Extract<Exclude<Extract<Promise<boolean>, unknown>, never>, unknown>, never> => {
  const { dest, stats } = request;
  const { options, limit } = request;
  if (!(options.update ?? false)) {
    return false;
  }
  const destStats: FileStats | undefined = await lstatOptional(dest, limit);
  if (typeof destStats !== 'undefined' && destStats.mtimeMs >= stats.mtimeMs) {
    options.onSkip?.();
    return true;
  }
  return false;
};
export const immediate = async function immediate<T>(fn: () => Promise<T>): Promise<T> {
  return await fn();
};
