import * as path from 'node:path';
import {
  errnoCode,
  fromErrno,
  type FsErrorCode,
  isMissing,
} from './errors.js';
import {
  NUMBER_183,
  NUMBER_24,
  ONE,
  SIXTY,
  THOUSAND,
  TWO,
  ZERO,
} from './numbers.js';
import { createLimiter } from './parallel.js';
import { formatMode } from './mode.js';
import { fs } from './runtime.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
import type { RunContext } from './types.js';
import { walkDir } from './traversal/walk.js';

export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
type StatsView = Ro<FileStats>;
export type FollowedTarget = Awaited<ReturnType<RunContext['sandbox']['resolveFollow']>>;
export type WalkEntry = { readonly name: string; readonly path: string }
  & { readonly stats: Awaited<ReturnType<typeof fs.lstat>> };
export interface ResolvedWalkOptions {
  readonly concurrency: number;
  readonly followSymlinks: boolean;
  readonly includeHidden: boolean;
  readonly maxDepth?: number;
  readonly recursive: boolean;
  readonly signal: AbortSignal;
}
export interface WalkOptions {
  readonly concurrency?: number;
  readonly followSymlinks?: boolean;
  readonly includeHidden?: boolean;
  readonly maxDepth?: number;
  readonly recursive?: boolean;
  readonly signal?: AbortSignal;
}
export const syscall = async function syscall<T>(run: () => Promise<T>, fallback: FsErrorCode = 'io'): Promise<T> {
  return await Promise.resolve()
    .then(run)
    .catch((error: unknown): never => {
      throw fromErrno(error, fallback);
    });
};
export const optionalLstat = async (target: string): Promise<FileStats | undefined> => {
  try {
    return await fs.lstat(target);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error, 'access');
    }
    return NO_VALUE;
  }
};
export const walkAll = async (root: string, options: Ro<WalkOptions> = {}): Promise<WalkEntry[]> => {
  const maxDepth: number = options.maxDepth ?? (options.recursive ?? true ? Infinity : ZERO);
  const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(Math.max(ONE, options.concurrency ?? ONE));
  return await walkDir(
    root,
    ZERO,
    maxDepth,
    options,
    gate,
  );
};
export const num = (value: number | bigint): number => {
  if (typeof value === 'bigint') {
    return Number(value);
  }
  return value;
};
export const formatDate = (date: Ro<Date>, now: Ro<Date> = new Date()): string => {
  const month: string = date.toLocaleString('en-US', { month: 'short' });
  const day: string = String(date.getDate()).padStart(TWO, ' ');
  const sixMonths: number = NUMBER_183 * NUMBER_24 * SIXTY * SIXTY * THOUSAND;
  const recent: boolean = Math.abs(now.getTime() - date.getTime()) < sixMonths;
  const time: string = recent
    ? `${String(date.getHours()).padStart(TWO, '0')}:${String(date.getMinutes()).padStart(TWO, '0')}`
    : String(date.getFullYear());
  return `${month} ${day} ${recent ? time : ` ${time}`}`;
};
type StatKind
  = 'isDirectory' | 'isSymbolicLink' | 'isFile' | 'isFIFO' | 'isSocket' | 'isCharacterDevice' | 'isBlockDevice';
const STAT_KINDS: readonly StatKind[] = [
  'isDirectory',
  'isSymbolicLink',
  'isFile',
  'isFIFO',
  'isSocket',
  'isCharacterDevice',
  'isBlockDevice',
];
const STAT_NAMES: readonly string[] = [
  'directory',
  'symbolic link',
  'regular file',
  'fifo',
  'socket',
  'character special file',
  'block special file',
];
export const typeName = (stats: StatsView): string => {
  for (const [index, kind] of STAT_KINDS.entries()) {
    if (stats[kind]()) {
      return String(STAT_NAMES[index]);
    }
  }
  return 'unknown';
};
export const modeString = (stats: StatsView): string => formatMode(num(stats.mode));
export const isSubpath = (parent: string, child: string): boolean => {
  const rel: string = path.relative(parent, child);
  if (rel === '') {
    return true;
  }
  if (rel.startsWith('..')) {
    return false;
  }
  return !path.isAbsolute(rel);
};
export const isExists = (error: unknown): boolean => errnoCode(error) === 'EEXIST';
