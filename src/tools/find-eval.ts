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
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { num } from '../core/fsutil.js';

/**
 * Matches the name, path and regex predicates against the basename and path.
 *
 * @param full - Absolute entry path used by the path and regex predicates.
 * @param base - Basename used by the name and iname predicates.
 * @param patterns - Compiled matchers.
 * @returns True when every string predicate accepts the entry.
 */
export const stringMatches = (full: string, base: string, patterns: DeepReadonly<Patterns>): boolean => {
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

/**
 * Applies a tri-state signed comparison.
 *
 * @param sign - 1 for `+`, -1 for `-`, 0 for equality.
 * @param actual - Measured value.
 * @param expected - Parsed threshold.
 * @returns True when the signed comparison holds.
 */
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

/**
 * Compares a numeric id predicate where null means "no such name".
 *
 * @param expected - Requested id, null for an unknown name, or undefined.
 * @param actual - Entry id.
 * @returns True when the id predicate is absent or equal.
 */
const idMatches = (expected: number | null | undefined, actual: number): boolean => {
  if (typeof expected === 'undefined') {
    return true;
  }
  if (expected === null) {
    return false;
  }
  return actual === expected;
};

/**
 * Checks the same-file, uid and gid ownership predicates.
 *
 * @param stats - Entry stats.
 * @param patterns - Resolved predicates.
 * @returns True when the identity predicates accept the entry.
 */
export const ownerMatches = (stats: DeepReadonly<EntryStats>, patterns: DeepReadonly<Patterns>): boolean => {
  if (typeof patterns.samefile !== 'undefined') {
    if (num(stats.dev) !== patterns.samefile.dev || num(stats.ino) !== patterns.samefile.ino) {
      return false;
    }
  }
  if (!idMatches(patterns.uid, num(stats.uid))) {
    return false;
  }
  if (!idMatches(patterns.gid, num(stats.gid))) {
    return false;
  }
  return true;
};

/**
 * Reports whether a directory has no children or a non-directory has no bytes.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @returns True when the entry is empty.
 */
export const isEmpty = async (full: string, stats: DeepReadonly<EntryStats>): Promise<boolean> => {
  if (stats.isDirectory()) {
    return (await fs.readdir(full)).length === ZERO;
  }
  return num(stats.size) === ZERO;
};

/**
 * Checks a symlink target against the lname and ilname globs.
 *
 * @param full - Absolute entry path.
 * @param stats - Entry stats.
 * @param matchers - Symlink-target glob matchers.
 * @returns True when no target predicate is set or the target matches.
 */
export const targetMatches = async (
  full: string,
  stats: DeepReadonly<EntryStats>,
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

/**
 * Checks the `-newer` and `-newerXY` reference-time predicates.
 *
 * @param stats - Entry stats.
 * @param patterns - Resolved predicates.
 * @returns True when the entry is newer than every reference.
 */
export const newerMatches = (stats: DeepReadonly<EntryStats>, { newer, newerXY }: DeepReadonly<Patterns>): boolean => {
  if (typeof newer !== 'undefined' && num(stats.mtimeMs) <= newer) {
    return false;
  }
  if (typeof newerXY !== 'undefined' && timeValue(stats, newerXY.xLetter) <= newerXY.value) {
    return false;
  }
  return true;
};
