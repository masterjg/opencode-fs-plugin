import {
  compareSigned,
  newerMatches,
  ownerMatches,
} from './find-eval.js';
import type {
  EntryStats,
  FindInput,
  ScanSettings,
} from './find-match-types.js';
import {
  FIVE,
  FOUR,
  KIBIBYTE,
  NEGATIVE_ONE,
  NUMBER_512,
  NUMBER_60000,
  NUMBER_86400000,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import { typeOf } from './find-printf.js';

const SIZE_UNITS: ReadonlyMap<string, number> = new Map([
  ['b', NUMBER_512],
  ['c', ONE],
  ['E', KIBIBYTE ** SIX],
  ['G', KIBIBYTE ** THREE],
  ['k', KIBIBYTE],
  ['M', KIBIBYTE ** TWO],
  ['P', KIBIBYTE ** FIVE],
  ['T', KIBIBYTE ** FOUR],
  ['w', TWO],
]);

/**
 * Parses a GNU `-size` number with its optional unit suffix.
 *
 * @param value - Unsigned size body.
 * @returns The size in bytes, rounded up.
 */
const parseFindSize = function parseFindSize(value: string): number {
  const match: RegExpExecArray | null = (/^(?<number>\d+(?:\.\d+)?)(?<unit>[cwbkMGTPE]?)$/u).exec(value);
  if (match === null) {
    throw new FsError(`Invalid size: ${value}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  const unit: string = groupText(
    groups,
    'unit',
    '',
  );
  return Math.ceil(Number(groups.number) * (SIZE_UNITS.get(unit) ?? ONE));
};

/**
 * Compares the entry size against a GNU `-size` expression.
 *
 * @param stats - Entry stats.
 * @param expression - Signed size expression such as `+10k`.
 * @returns True when the size comparison holds.
 */
const sizeMatches = function sizeMatches(stats: DeepReadonly<EntryStats>, expression: string): boolean {
  let sign: typeof ZERO | typeof ONE | typeof NEGATIVE_ONE = ZERO;
  if (expression.startsWith('+')) {
    sign = ONE;
  } else if (expression.startsWith('-')) {
    sign = NEGATIVE_ONE;
  }
  const body: string = sign === ZERO ? expression : expression.slice(ONE);
  return compareSigned(
    sign,
    num(stats.size),
    parseFindSize(body),
  );
};

/**
 * Applies a signed numeric comparison, flooring on equality when asked.
 *
 * @param value - Actual value.
 * @param expression - Signed comparison expression.
 * @param whole - Whether an equality test floors the value first.
 * @returns True when the comparison holds.
 */
const expressionMatches = function expressionMatches(value: number, expression: string, whole: boolean): boolean {
  const actual: number = whole ? Math.floor(value) : value;
  if (expression.startsWith('+')) {
    return actual > Number(expression.slice(ONE));
  }
  if (expression.startsWith('-')) {
    return actual < Number(expression.slice(ONE));
  }
  return actual === Number(expression);
};

/** One scalar predicate check against entry stats and input. */
type ScalarCheck = (stats: DeepReadonly<EntryStats>, input: DeepReadonly<FindInput>) => boolean;

/** Predicate list for scalar checks. */
const SCALAR_CHECKS: readonly ScalarCheck[] = [
  (stats, input): boolean => typeof input.type === 'undefined' || typeOf(stats) === input.type,
  (stats, input): boolean => typeof input.size === 'undefined' || sizeMatches(stats, input.size),
  (stats, input): boolean => typeof input.perm === 'undefined'
    || bitwiseAnd(num(stats.mode), OCTAL_7777) === Number.parseInt(input.perm, 8),
  (stats, input): boolean => {
    if (typeof input.links === 'undefined') {
      return true;
    }
    return expressionMatches(
      num(stats.nlink),
      input.links,
      false,
    );
  },
  (stats, input): boolean => typeof input.inum === 'undefined' || num(stats.ino) === input.inum,
];

/**
 * Runs every type, size, mode, link and inode check against one entry.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns True when every configured scalar check passes.
 */
const scalarMatches = (stats: DeepReadonly<EntryStats>, input: DeepReadonly<FindInput>): boolean => {
  const matches: boolean = SCALAR_CHECKS.every(
    (check: ScalarCheck): boolean => check(stats, input),
  );
  return matches;
};

/**
 * Checks the modification age against `-mtime` and `-mmin`.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns True when both age predicates pass.
 */
const ageMatchesInput = function ageMatchesInput(
  stats: DeepReadonly<EntryStats>,
  input: DeepReadonly<FindInput>,
): boolean {
  const elapsed: number = Date.now() - num(stats.mtimeMs);
  const windows: readonly (readonly [string | undefined, number])[] = [
    [input.mtime, NUMBER_86400000],
    [input.mmin, NUMBER_60000],
  ];
  for (const [expression, unit] of windows) {
    if (typeof expression !== 'undefined' && !expressionMatches(
      elapsed / unit,
      expression,
      true,
    )) {
      return false;
    }
  }
  return true;
};

/**
 * Runs the cheap scalar, age, newer and owner predicate groups in order.
 *
 * @param stats - Entry stats.
 * @param settings - Per-entry input and resolved predicates.
 * @returns True when every metadata predicate passes.
 */
export const metadataMatches = function metadataMatches(
  stats: DeepReadonly<EntryStats>,
  settings: DeepReadonly<ScanSettings>,
): boolean {
  return (
    scalarMatches(stats, settings.input)
    && ageMatchesInput(stats, settings.input)
    && newerMatches(stats, settings.patterns)
    && ownerMatches(stats, settings.patterns)
  );
};
