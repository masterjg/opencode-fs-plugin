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
import { FsError } from '../core/errors.js';

type InputFlag = (input: DeepReadonly<Input>) => boolean;
type TextTransform = (text: string) => string;

/** Parses one GNU `-k` key expression. @param value - Key text. @returns Parsed key. */
const keyGroups = (value: string): Record<string, string> => {
  const keyPattern = new RegExp(
    [
      '^(?<startField>\\d+)(?:\\.(?<startChar>\\d+))?',
      '(?:,(?<endField>\\d+)(?:\\.(?<endChar>\\d+))?)?',
      '(?<modifiers>[bdfghiMnrV]*)$',
    ].join(''),
    'u',
  );
  const match: RegExpExecArray | null = keyPattern.exec(value);
  if (match === null) {
    throw new FsError(`invalid sort key: ${value}`, 'invalid');
  }
  return matchGroups(match);
};

const optionalKeyFields = (
  groups: DeepReadonly<Record<string, string>>,
): Pick<KeySpec, 'endChar' | 'endField' | 'startChar'> => {
  const {
    endChar,
    endField,
    startChar,
  }: Record<string, string | undefined> = groups;
  return {
    ...typeof startChar === 'undefined' ? {} : { startChar: Number(startChar) },
    ...typeof endField === 'undefined' ? {} : { endField: Number(endField) },
    ...typeof endChar === 'undefined' ? {} : { endChar: Number(endChar) },
  };
};

export const parseKey = (value: string): KeySpec => {
  const groups: Readonly<Record<string, string>> = keyGroups(value);
  const startField: string = groupText(
    groups,
    'startField',
    '',
  );
  return {
    startField: Number(startField),
    ...optionalKeyFields(groups),
    modifiers: new Set(groupText(
      groups,
      'modifiers',
      '',
    ).split('')),
  };
};

/** Applies the global reverse flag. @param result - Unreversed comparison result. @param input - Tool input. @returns Possibly negated result. */
export const applyReverse = (result: number, input: DeepReadonly<Input>): number => {
  if (input.reverse ?? false) {
    return -result;
  }
  return result;
};

/** Compares the whole line when the selected key ties. @param a - Left record. @param b - Right record. @param input - Tool input. @returns Sort order. */
export const compareWholeLine = (left: string, right: string, input: DeepReadonly<Input>): number => {
  if (input.stable ?? false) {
    return ZERO;
  }
  const result: number = left.localeCompare(right);
  return result === ZERO ? ZERO : applyReverse(result, input);
};

/** Splits a record into fields on the configured separator or whitespace. @param value - Record text. @param separator - Configured separator, or undefined for whitespace. @returns The field list. */
const splitFields = (value: string, separator: string | undefined): string[] => {
  if (typeof separator === 'undefined') {
    return value.split(/\s+/u);
  }
  return value.split(separator);
};

/** Extracts and normalizes the text covered by one key range. @param value - Record text. @param spec - Key range. @param input - Tool input. @returns Key text. */
const charRange = (text: string, spec: DeepReadonly<KeySpec>): string => {
  let result: string = text;
  if (typeof spec.startChar !== 'undefined') {
    result = result.slice(Math.max(ZERO, spec.startChar - ONE));
  }
  if (typeof spec.endChar !== 'undefined') {
    result = result.slice(ZERO, Math.max(ZERO, spec.endChar));
  }
  return result;
};

const trimIgnoredBlanks = (text: string, spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): string => {
  if (spec.modifiers.has('b') || (input.ignoreLeadingBlanks ?? false)) {
    return text.trimStart();
  }
  return text;
};

export const keyText = (value: string, spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): string => {
  const fields: string[] = splitFields(value, input.separator);
  const endField: number = spec.endField ?? fields.length;
  const text: string = fields.slice(spec.startField - ONE, endField).join(input.separator ?? ' ');
  return trimIgnoredBlanks(
    charRange(text, spec),
    spec,
    input,
  );
};

/** Builds the whole-line key, optionally narrowing to one field. @param value - Record text. @param input - Tool input. @returns Key text. */
export const key = (value: string, input: DeepReadonly<Input>): string => {
  let text: string = input.ignoreLeadingBlanks ?? false ? value.trimStart() : value;
  if (typeof input.field !== 'undefined') {
    text = splitFields(text, input.separator)[input.field - ONE] ?? '';
  }
  return text;
};
const NON_PRINTING = new RegExp(
  `[${String.fromCharCode(ZERO)}-${String.fromCharCode(EIGHT)}${String.fromCharCode(ELEVEN)}-${String.fromCharCode(NUMBER_31)}${String.fromCharCode(NUMBER_127)}]`,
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

/** Applies the active text normalization stages. @param value - Input text. @param input - Tool input. @param spec - Key range, if any. @returns Normalized text. */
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

/** Parses a human-readable size with an optional binary suffix. @param value - Field text. @returns Parsed size, or zero. */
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
  return Number(groups.number) * (KIBIBYTE ** (suffix === '' ? ZERO : 'KMGTPEZY'.indexOf(suffix) + ONE));
};

/** Compares one version component, numeric when both are digits. @param a - Left component. @param b - Right component. @returns Sort order. */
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

/** Compares two names with natural version ordering. @param left - Left name. @param right - Right name. @returns Sort order. */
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

/** Compares two values with the first active value mode, else normalized text. @param left - Left value. @param right - Right value. @param input - Tool input. @param spec - Key range, if any. @returns Sort order. */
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
