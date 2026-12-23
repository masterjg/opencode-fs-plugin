import type { DeepReadonly } from '../core/readonly.js';
import type { fs } from '../core/runtime.js';
import { mapValue } from '../core/collection.js';
import { num } from '../core/fsutil.js';

export interface NewerXY {
  value: number;
  xLetter: 'a' | 'c' | 'm' | 'B';
  yLetter: 'a' | 'c' | 'm' | 'B';
}

export type Matcher = ((value: string) => boolean) | undefined;

/** Predicates resolved once per run from the tool input. */
export interface Patterns {
  fstype?: string | undefined;
  fstypeCache: Map<string, string>;
  gid?: number | null | undefined;
  ilnameMatch?: Matcher;
  inameMatch?: Matcher;
  iregex?: RegExp | undefined;
  lnameMatch?: Matcher;
  nameMatch?: Matcher;
  newer?: number | undefined;
  newerXY?: NewerXY | undefined;
  pathMatch?: Matcher;
  regex?: RegExp | undefined;
  samefile?: { dev: number; ino: number } | undefined;
  uid?: number | null | undefined;
}

/** The `find` input fields the per-entry predicates read. */
export interface FindInput {
  empty?: boolean | undefined;
  inum?: number | undefined;
  links?: string | undefined;
  mmin?: string | undefined;
  mtime?: string | undefined;
  perm?: string | undefined;
  printf?: string | undefined;
  size?: string | undefined;
  type?: 'f' | 'd' | 'l' | 'p' | 's' | undefined;
}

export type EntryStats = Awaited<ReturnType<typeof fs.lstat>>;

/** The per-entry input and resolved predicates shared by one scan. */
export interface ScanSettings<I extends FindInput = FindInput> {
  readonly input: I;
  readonly patterns: Patterns;
}

/** One rendered match with its display path and scan settings. */
export type MatchView<I extends FindInput = FindInput> = ScanSettings<I>
  & Readonly<{
    display: string;
    full: string;
  }>
  & Readonly<{
    depth: number;
    root: string;
    stats: EntryStats;
  }>;
const TIME_FIELDS: ReadonlyMap<string, 'atimeMs' | 'birthtimeMs' | 'ctimeMs' | 'mtimeMs'> = new Map([
  ['a', 'atimeMs'],
  ['B', 'birthtimeMs'],
  ['c', 'ctimeMs'],
  ['m', 'mtimeMs'],
]);

/**
 * Reads one of the four GNU time fields as a numeric timestamp.
 *
 * @param stats - Entry stats.
 * @param field - Lowercase or uppercase time letter.
 * @returns Milliseconds for the requested field.
 */
export const timeValue = function timeValue(stats: DeepReadonly<EntryStats>, field: 'a' | 'c' | 'm' | 'B'): number {
  const key: 'atimeMs' | 'birthtimeMs' | 'ctimeMs' | 'mtimeMs' = mapValue(
    TIME_FIELDS,
    field,
    'mtimeMs',
  );
  const value: number | bigint = stats[key];
  return num(value);
};
