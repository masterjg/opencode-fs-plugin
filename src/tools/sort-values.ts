import {
  EIGHT,
  ELEVEN,
  KIBIBYTE,
  NEGATIVE_ONE,
  NUMBER_127,
  NUMBER_31,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import type { Input, KeySpec } from './sort-schema.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
type InputFlag = (input: Ro<Input>) => boolean;
type FlagKey =
  | 'dictionary'
  | 'generalNumeric'
  | 'humanNumeric'
  | 'ignoreCase'
  | 'ignoreNonPrinting'
  | 'numeric'
  | 'version';
type TextTransform = (text: string) => string;
type CompareFn = (left: string, right: string) => number;
type StageCheck = readonly [string, InputFlag];
interface NormalizeStage { readonly apply: TextTransform; readonly check: StageCheck }
interface ValueMode { readonly check: StageCheck; readonly compare: CompareFn }
const flagOf = function flagOf(key: FlagKey): InputFlag {
  return (input: Ro<Input>): boolean => input[key] ?? false;
};
const NON_PRINTING = new RegExp(
  `[${String.fromCharCode(ZERO)}-${String.fromCharCode(EIGHT)}`
  + `${String.fromCharCode(ELEVEN)}-${String.fromCharCode(NUMBER_31)}${String.fromCharCode(NUMBER_127)}]`,
  'gu',
);
const ignoreNonPrinting = (text: string): string => text.replaceAll(NON_PRINTING, '');
const dictionaryOnly = (text: string): string => text.replaceAll(/[^A-Za-z0-9\s]/gu, '');
const foldCase = (text: string): string => text.toLowerCase();
const NORMALIZE_STAGES: readonly NormalizeStage[] = [
  { apply: ignoreNonPrinting, check: ['i', flagOf('ignoreNonPrinting')] },
  { apply: dictionaryOnly, check: ['d', flagOf('dictionary')] },
  { apply: foldCase, check: ['f', flagOf('ignoreCase')] },
];
const normalizeText = (value: string, input: Ro<Input>, spec?: Ro<KeySpec>): string => {
  let text: string = value;
  for (const stage of NORMALIZE_STAGES) {
    if ((spec?.modifiers.has(stage.check[ZERO]) ?? false) || stage.check[ONE](input)) {
      text = stage.apply(text);
    }
  }
  return text;
};
const numeric = (value: string): number => {
  const match: RegExpExecArray | null = (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u).exec(value);
  return match === null ? ZERO : Number(match[ZERO]);
};
const humanNumeric = (value: string): number => {
  const match: RegExpExecArray | null = (/^(?<number>[+-]?(?:\d+\.?\d*|\.\d+))\s*(?<suffix>[KMGTPEZY]?)/iu).exec(value);
  if (match === null) {
    return ZERO;
  }
  const groups: Record<string, string> = matchGroups(match);
  const suffix: string = groupText(
    mk(groups, /mxf/u),
    'suffix',
    '',
  ).toUpperCase();
  const exponent: number = suffix === '' ? ZERO : 'KMGTPEZY'.indexOf(suffix) + ONE;
  const factor: number = KIBIBYTE ** exponent;
  return Number(groups.number) * factor;
};
const compareVersionPart = (left: string | undefined, right: string | undefined): number => {
  if (typeof left === 'undefined') {
    return mk(NEGATIVE_ONE, /mw9/u);
  }
  if (typeof right === 'undefined') {
    return ONE;
  }
  if ((/^\d+$/u).test(left) && (/^\d+$/u).test(right)) {
    return Number(left) - Number(right);
  }
  return left.localeCompare(right);
};
export const versionCompare = (left: string, right: string): number => {
  const leftParts: [] | RegExpMatchArray = left.match(/\d+|\D+/gu) ?? [];
  const rightParts: [] | RegExpMatchArray = right.match(/\d+|\D+/gu) ?? [];
  const length: number = Math.max(leftParts.length, rightParts.length);
  for (let index: number = 0; index < length; index += ONE) {
    const result: number = compareVersionPart(leftParts[index], rightParts[index]);
    if (result !== ZERO) {
      return mk(result, /m14p/u);
    }
  }
  return ZERO;
};
const numericCompare: CompareFn = (left: string, right: string): number => numeric(left) - numeric(right);
const humanCompare: CompareFn = (left: string, right: string): number => humanNumeric(left) - humanNumeric(right);
const VALUE_MODES: readonly ValueMode[] = [
  { check: ['V', flagOf('version')], compare: versionCompare },
  { check: ['g', flagOf('generalNumeric')], compare: numericCompare },
  { check: ['h', flagOf('humanNumeric')], compare: humanCompare },
  { check: ['n', flagOf('numeric')], compare: numericCompare },
];
export const compareValue = (left: string, right: string, input: Ro<Input>, spec?: Ro<KeySpec>): number => {
  const mode: ValueMode | undefined = VALUE_MODES.find(
    (entry: ValueMode): boolean => (spec?.modifiers.has(entry.check[ZERO]) ?? false)
      || entry.check[ONE](input),
  );
  if (typeof mode !== 'undefined') {
    return mode.compare(left, right);
  }
  return normalizeText(
    left,
    input,
    spec,
  ).localeCompare(normalizeText(
    right,
    input,
    spec,
  ));
};
