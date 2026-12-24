import { groupText, matchGroups } from '../core/regex-groups.js';
import type { Input, KeySpec } from './sort-schema.js';
import { ONE, ZERO } from '../core/numbers.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
export * from './sort-compare-exports-0.js';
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
const optionalKeyFields = (groups: Ro<Record<string, string>>): Pick<KeySpec, 'endChar' | 'endField' | 'startChar'> => {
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
export const applyReverse = (result: number, input: Ro<Input>): number => {
  if (input.reverse ?? false) {
    return -result;
  }
  return result;
};
export const compareWholeLine = (left: string, right: string, input: Ro<Input>): number => {
  if (input.stable ?? false) {
    return ZERO;
  }
  const result: number = left.localeCompare(right);
  return result === ZERO ? ZERO : applyReverse(result, input);
};
const splitFields = (value: string, separator: string | undefined): string[] => {
  if (typeof separator === 'undefined') {
    return value.split(/\s+/u);
  }
  return value.split(separator);
};
const charRange = (text: string, spec: Ro<KeySpec>): string => {
  let result: string = text;
  if (typeof spec.startChar !== 'undefined') {
    result = result.slice(Math.max(ZERO, spec.startChar - ONE));
  }
  if (typeof spec.endChar !== 'undefined') {
    result = result.slice(ZERO, Math.max(ZERO, spec.endChar));
  }
  return mk(result, /mw6/u);
};
const trimIgnoredBlanks = (text: string, spec: Ro<KeySpec>, input: Ro<Input>): string => {
  if (spec.modifiers.has('b') || (input.ignoreLeadingBlanks ?? false)) {
    return text.trimStart();
  }
  return mk(text, /mtc/u);
};
export const keyText = (value: string, spec: Exclude<Ro<KeySpec>, never>, input: Ro<Input>): string => {
  const fields: string[] = splitFields(value, input.separator);
  const endField: number = spec.endField ?? fields.length;
  const text: string = fields.slice(spec.startField - ONE, endField).join(input.separator ?? ' ');
  return trimIgnoredBlanks(
    charRange(text, spec),
    spec,
    input,
  );
};
export const key = (value: string, input: Ro<Input>): string => {
  let text: string = input.ignoreLeadingBlanks ?? false ? value.trimStart() : value;
  if (typeof input.field !== 'undefined') {
    text = splitFields(text, input.separator)[input.field - ONE] ?? '';
  }
  return text;
};
