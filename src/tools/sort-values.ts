import {
  EIGHT,
  ELEVEN,
  KIBIBYTE,
  NEGATIVE_ONE,
  NUMBER_127,
  NUMBER_31,
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import type { Input, KeySpec } from './sort-schema.js';
import type { DeepReadonly } from '../core/readonly.js';

type InputFlag = (input: DeepReadonly<Input>) => boolean;
type TextTransform = (text: string) => string;

const NON_PRINTING = new RegExp(
  `[${String.fromCharCode(ZERO)}-${String.fromCharCode(EIGHT)}`
  + `${String.fromCharCode(ELEVEN)}-${String.fromCharCode(NUMBER_31)}${String.fromCharCode(NUMBER_127)}]`,
  'gu',
);
const NORMALIZE_STAGES: readonly (readonly [
  string,
  InputFlag,
  TextTransform,
])[] = [
  [
    'i',
    (input: DeepReadonly<Input>): boolean => input.ignoreNonPrinting ?? false,
    (text: string): string => text.replaceAll(NON_PRINTING, ''),
  ],
  [
    'd',
    (input: DeepReadonly<Input>): boolean => input.dictionary ?? false,
    (text: string): string => text.replaceAll(/[^A-Za-z0-9\s]/gu, ''),
  ],
  [
    'f',
    (input: DeepReadonly<Input>): boolean => input.ignoreCase ?? false,
    (text: string): string => text.toLowerCase(),
  ],
];

/**
 * Applies the active text normalization stages.
 *
 * @param value - Input text.
 * @param input - Tool input.
 * @param spec - Key range, if any.
 * @returns Normalized text.
 */
const normalizeText = (value: string, input: DeepReadonly<Input>, spec?: DeepReadonly<KeySpec>): string => {
  let text: string = value;
  for (const [
    modifier,
    flag,
    apply,
  ] of NORMALIZE_STAGES) {
    if ((spec?.modifiers.has(modifier) ?? false) || flag(input)) {
      text = apply(text);
    }
  }
  return text;
};

/** Parses the leading number of a field. @param value - Field text. @returns Parsed number, or zero. */
const numeric = (value: string): number => {
  const match: RegExpExecArray | null = (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u).exec(value);
  return match === null ? ZERO : Number(match[ZERO]);
};

/**
 * Parses a human-readable size with an optional binary suffix.
 *
 * @param value - Field text.
 * @returns Parsed size, or zero.
 */
const humanNumeric = (value: string): number => {
  const match: RegExpExecArray | null = (/^(?<number>[+-]?(?:\d+\.?\d*|\.\d+))\s*(?<suffix>[KMGTPEZY]?)/iu).exec(value);
  if (match === null) {
    return ZERO;
  }
  const groups: Record<string, string> = matchGroups(match);
  const suffix: string = groupText(
    groups,
    'suffix',
    '',
  ).toUpperCase();
  const exponent: number = suffix === '' ? ZERO : 'KMGTPEZY'.indexOf(suffix) + ONE;
  const factor: number = KIBIBYTE ** exponent;
  return Number(groups.number) * factor;
};

/**
 * Compares one version component, numeric when both are digits.
 *
 * @param left - Left component.
 * @param right - Right component.
 * @returns Sort order.
 */
const compareVersionPart = (left: string | undefined, right: string | undefined): number => {
  if (typeof left === 'undefined') {
    return NEGATIVE_ONE;
  }
  if (typeof right === 'undefined') {
    return ONE;
  }
  if ((/^\d+$/u).test(left) && (/^\d+$/u).test(right)) {
    return Number(left) - Number(right);
  }
  return left.localeCompare(right);
};

/**
 * Compares two names with natural version ordering.
 *
 * @param left - Left name.
 * @param right - Right name.
 * @returns Sort order.
 */
export const versionCompare = (left: string, right: string): number => {
  const leftParts: [] | RegExpMatchArray = left.match(/\d+|\D+/gu) ?? [];
  const rightParts: [] | RegExpMatchArray = right.match(/\d+|\D+/gu) ?? [];
  const length: number = Math.max(leftParts.length, rightParts.length);
  for (let index: number = 0; index < length; index += ONE) {
    const result: number = compareVersionPart(leftParts[index], rightParts[index]);
    if (result !== ZERO) {
      return result;
    }
  }
  return ZERO;
};
type ValueMode = readonly [
  string,
  InputFlag,
  (left: string, right: string) => number,
];
const VALUE_MODES: readonly ValueMode[] = [
  [
    'V',
    (input: DeepReadonly<Input>): boolean => input.version ?? false,
    versionCompare,
  ],
  [
    'g',
    (input: DeepReadonly<Input>): boolean => input.generalNumeric ?? false,
    (left: string, right: string): number => numeric(left) - numeric(right),
  ],
  [
    'h',
    (input: DeepReadonly<Input>): boolean => input.humanNumeric ?? false,
    (left: string, right: string): number => humanNumeric(left) - humanNumeric(right),
  ],
  [
    'n',
    (input: DeepReadonly<Input>): boolean => input.numeric ?? false,
    (left: string, right: string): number => numeric(left) - numeric(right),
  ],
];

/**
 * Compares two values with the first active value mode, else normalized text.
 *
 * @param left - Left value.
 * @param right - Right value.
 * @param input - Tool input.
 * @param spec - Key range, if any.
 * @returns Sort order.
 */
export const compareValue = (
  left: string,
  right: string,
  input: DeepReadonly<Input>,
  spec?: DeepReadonly<KeySpec>,
): number => {
  const mode: ValueMode | undefined = VALUE_MODES.find(
    ([modifier, flag]: ValueMode): boolean => (spec?.modifiers.has(modifier) ?? false) || flag(input),
  );
  if (typeof mode !== 'undefined') {
    return mode[TWO](left, right);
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
