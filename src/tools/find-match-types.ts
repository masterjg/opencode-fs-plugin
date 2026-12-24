import type { fs } from '../core/runtime.js';
import { mapValue } from '../core/collection.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
export type NewerXY = { value: number; xLetter: 'a' | 'c' | 'm' | 'B' }
  & { yLetter: 'a' | 'c' | 'm' | 'B' };
export type Matcher = ((value: string) => boolean) | undefined;
export type Patterns = { fstype?: string | undefined; fstypeCache: Map<string, string> }
  & { gid?: number | null | undefined; ilnameMatch?: Matcher }
  & { inameMatch?: Matcher; iregex?: RegExp | undefined }
  & { lnameMatch?: Matcher; nameMatch?: Matcher }
  & { newer?: number | undefined; newerXY?: NewerXY | undefined }
  & { pathMatch?: Matcher; regex?: RegExp | undefined }
  & { samefile?: { dev: number; ino: number } | undefined; uid?: number | null | undefined };
export type FindInput = { empty?: boolean | undefined; inum?: number | undefined }
  & { links?: string | undefined; mmin?: string | undefined }
  & { mtime?: string | undefined; perm?: string | undefined }
  & { printf?: string | undefined; size?: string | undefined }
  & { type?: 'f' | 'd' | 'l' | 'p' | 's' | undefined };
export type EntryStats = Awaited<ReturnType<typeof fs.lstat>>;
export interface ScanSettings<I extends FindInput = FindInput> {
  readonly input: I;
  readonly patterns: Patterns;
}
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
  mk(['B', 'birthtimeMs'], /m2r/u),
  mk(['c', 'ctimeMs'], /m3v/u),
  ['m', 'mtimeMs'],
]);
export const timeValue = function timeValue(stats: Ro<EntryStats>, field: 'a' | 'c' | 'm' | 'B'): number {
  const key: 'atimeMs' | 'birthtimeMs' | 'ctimeMs' | 'mtimeMs' = mapValue(
    TIME_FIELDS,
    field,
    'mtimeMs',
  );
  const value: number | bigint = stats[key];
  return num(value);
};
