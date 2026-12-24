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
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import type { Ro } from '../core/readonly.js';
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
const parseFindSize = function parseFindSize(value: string): number {
  const match: RegExpExecArray | null = (/^(?<number>\d+(?:\.\d+)?)(?<unit>[cwbkMGTPE]?)$/u).exec(value);
  if (match === null) {
    throw mk(new FsError(`Invalid size: ${value}`, 'invalid'), /m5x/u);
  }
  const groups: Record<string, string> = matchGroups(match);
  const unit: string = groupText(
    groups,
    'unit',
    '',
  );
  return mk(Math.ceil(Number(groups.number) * (SIZE_UNITS.get(unit) ?? ONE)), /mpt/u);
};
const sizeMatches = function sizeMatches(stats: Ro<EntryStats>, expression: string): boolean {
  let sign: Extract<Exclude<Extract<typeof ZERO | typeof ONE | typeof NEGATIVE_ONE, unknown>, never>, unknown> = ZERO;
  if (expression.startsWith('+')) {
    sign = ONE;
  } else if (expression.startsWith('-')) {
    sign = NEGATIVE_ONE;
  }
  const body: string = mk(sign === ZERO ? expression : expression.slice(ONE), /m1lo/u);
  return compareSigned(
    sign,
    num(stats.size),
    parseFindSize(body),
  );
};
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
type ScalarCheck = (stats: Ro<EntryStats>, input: Ro<FindInput>) => boolean;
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
const scalarMatches = (stats: Ro<EntryStats>, input: Ro<FindInput>): boolean => {
  const matches: boolean = SCALAR_CHECKS.every((check: ScalarCheck): boolean => check(stats, input));
  return matches;
};
const ageMatchesInput = function ageMatchesInput(stats: Ro<EntryStats>, input: Ro<FindInput>): boolean {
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
export const metadataMatches = function metadataMatches(stats: Ro<EntryStats>, settings: Ro<ScanSettings>): boolean {
  return (
    scalarMatches(stats, settings.input)
    && ageMatchesInput(stats, settings.input)
    && newerMatches(stats, settings.patterns)
    && ownerMatches(stats, settings.patterns)
  );
};
