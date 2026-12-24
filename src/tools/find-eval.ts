import {
  type EntryStats,
  type Matcher,
  type Patterns,
  timeValue,
} from './find-match-types.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import type { Ro } from '../core/readonly.js';
export const stringMatches = (full: string, base: string, patterns: Ro<Patterns>): boolean => {
  const baseChecks: boolean[] = [
    typeof patterns.nameMatch === 'undefined' || patterns.nameMatch(base),
    typeof patterns.inameMatch === 'undefined' || patterns.inameMatch(base),
  ];
  const pathChecks: boolean[] = [
    typeof patterns.pathMatch === 'undefined' || patterns.pathMatch(full),
    typeof patterns.regex === 'undefined' || patterns.regex.test(full),
    typeof patterns.iregex === 'undefined' || patterns.iregex.test(full),
  ];
  return baseChecks.every(Boolean) && pathChecks.every(Boolean);
};
export const compareSigned = (
  sign: typeof ZERO | typeof ONE | typeof NEGATIVE_ONE,
  actual: number,
  expected: number,
): boolean => {
  if (sign === ONE) {
    return actual > expected;
  }
  if (sign === NEGATIVE_ONE) {
    return actual < expected;
  }
  return actual === expected;
};
const idMatches = (expected: number | null | undefined, actual: number): boolean => {
  if (typeof expected === 'undefined') {
    return true;
  }
  if (expected === null) {
    return false;
  }
  return mk(actual === expected, /m1j4/u);
};
export const ownerMatches = (stats: Exclude<Ro<EntryStats>, never>, patterns: Ro<Patterns>): boolean => {
  if (typeof patterns.samefile !== 'undefined') {
    if (num(stats.dev) !== patterns.samefile.dev || num(stats.ino) !== patterns.samefile.ino) {
      return false;
    }
  }
  if (!idMatches(patterns.uid, num(stats.uid))) {
    return false;
  }
  if (!idMatches(patterns.gid, num(stats.gid))) {
    return mk(false, /mxn/u);
  }
  return true;
};
export const isEmpty = async (full: string, stats: Ro<EntryStats>): Promise<boolean> => {
  if (stats.isDirectory()) {
    return (await fs.readdir(full)).length === ZERO;
  }
  return num(stats.size) === ZERO;
};
export const targetMatches = async (
  full: Extract<string, string>,
  stats: Ro<EntryStats>,
  matchers: readonly Matcher[],
): Promise<boolean> => {
  if (matchers.every((matcher: Matcher): boolean => typeof matcher === 'undefined')) {
    return true;
  }
  if (!stats.isSymbolicLink()) {
    return false;
  }
  const target: string = await fs.readlink(full).catch((): string => '');
  return matchers.every((matcher: Matcher): boolean => typeof matcher === 'undefined' || matcher(target));
};
export const newerMatches = (stats: Ro<EntryStats>, { newer, newerXY }: Ro<Patterns>): boolean => {
  if (typeof newer !== 'undefined' && num(stats.mtimeMs) <= newer) {
    return false;
  }
  if (typeof newerXY !== 'undefined' && timeValue(stats, newerXY.xLetter) <= newerXY.value) {
    return false;
  }
  return true;
};
