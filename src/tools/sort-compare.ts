import { groupText, matchGroups } from '../core/regex-groups.js';
import type { Input, KeySpec } from './sort-schema.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
export { compareValue, versionCompare } from './sort-values.js';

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

/**
 * Applies the global reverse flag.
 *
 * @param result - Unreversed comparison result. @param input - Tool input. @returns Possibly negated result.
 */
export const applyReverse = (result: number, input: DeepReadonly<Input>): number => {
  if (input.reverse ?? false) {
    return -result;
  }
  return result;
};

/**
 * Compares the whole line when the selected key ties.
 *
 * @param a - Left record. @param b - Right record. @param input - Tool input. @returns Sort order.
 */
export const compareWholeLine = (left: string, right: string, input: DeepReadonly<Input>): number => {
  if (input.stable ?? false) {
    return ZERO;
  }
  const result: number = left.localeCompare(right);
  return result === ZERO ? ZERO : applyReverse(result, input);
};

/**
 * Splits a record into fields on the configured separator or whitespace.
 *
 * @param value - Record text. @param separator - Configured separator, or undefined for whitespace.
 * @returns The field list.
 */
const splitFields = (value: string, separator: string | undefined): string[] => {
  if (typeof separator === 'undefined') {
    return value.split(/\s+/u);
  }
  return value.split(separator);
};

/**
 * Extracts and normalizes the text covered by one key range.
 *
 * @param value - Record text. @param spec - Key range. @param input - Tool input. @returns Key text.
 */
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

/**
 * Builds the whole-line key, optionally narrowing to one field.
 *
 * @param value - Record text. @param input - Tool input. @returns Key text.
 */
export const key = (value: string, input: DeepReadonly<Input>): string => {
  let text: string = input.ignoreLeadingBlanks ?? false ? value.trimStart() : value;
  if (typeof input.field !== 'undefined') {
    text = splitFields(text, input.separator)[input.field - ONE] ?? '';
  }
  return text;
};
