import {
  BYTE_COUNT,
  NINE,
  NUMBER_122,
  NUMBER_32,
  NUMBER_48,
  NUMBER_57,
  NUMBER_65,
  NUMBER_90,
  NUMBER_97,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';

/**
 * Resolves the character behind one backslash escape.
 *
 * @param value - Set text containing the escape. @param index - Position of the backslash.
 * @returns The escaped character.
 */
const escapeAt = (value: string, index: number): string => {
  const next: string | undefined = value[index + ONE];
  if (typeof next === 'undefined') {
    throw new FsError('trailing escape in set.', 'invalid');
  }
  if (next === 'n') {
    return '\n';
  }
  if (next === 't') {
    return '\t';
  }
  if (next === 'r') {
    return '\r';
  }
  return next;
};

/**
 * Builds a code point range for the expanded set.
 *
 * @param start - First code point. @param end - Last code point. @returns The characters in the range.
 */
const expandRange = (start: number, end: number): string[] => {
  if (end < start) {
    throw new FsError('invalid set range.', 'invalid');
  }
  const output: string[] = [];
  for (let code: number = start; code <= end; code += ONE) {
    output.push(String.fromCodePoint(code));
  }
  return output;
};

/**
 * Expands one named character class.
 *
 * @param name - Class name between the colon markers. @returns The class characters.
 */
const characterClass = (name: string): string[] => {
  const ranges: Record<string, [number, number]> = {
    alpha: [NUMBER_65, NUMBER_122],
    digit: [NUMBER_48, NUMBER_57],
    lower: [NUMBER_97, NUMBER_122],
    space: [NINE, NUMBER_32],
    upper: [NUMBER_65, NUMBER_90],
  };
  const range: [number, number] | undefined = ranges[name];
  if (typeof range === 'undefined') {
    throw new FsError(`Unknown character class: ${name}`, 'invalid');
  }
  const output: string[] = [];
  for (let code: number = range[ZERO]; code <= range[ONE]; code += ONE) {
    if (name === 'alpha' && code > NUMBER_90 && code < NUMBER_97) {
      continue;
    }
    output.push(String.fromCharCode(code));
  }
  return output;
};

/**
 * Expands the set element at one index and reports its source length.
 *
 * @param value - Set text being scanned. @param index - Position of the next element.
 * @returns Expanded characters and source characters consumed.
 */
const expandAt = (value: string, index: number): { readonly chars: string[]; readonly consumed: number } => {
  const char: string = value.charAt(index);
  if (char === '\\') {
    return { chars: [escapeAt(value, index)], consumed: TWO };
  }
  if (char === '[' && value[index + ONE] === ':') {
    const end: number = value.indexOf(':]', index + TWO);
    if (end < ZERO) {
      throw new FsError('unterminated character class.', 'invalid');
    }
    return { chars: characterClass(value.slice(index + TWO, end)), consumed: end + TWO - index };
  }
  if (value[index + ONE] === '-' && typeof value[index + TWO] !== 'undefined') {
    return {
      chars: expandRange(Number(value.codePointAt(index)), Number(value.codePointAt(index + TWO))),
      consumed: THREE,
    };
  }
  return { chars: [char], consumed: ONE };
};

/** Expands a tr character set expression. @param value - Set expression. @returns Expanded characters. */
export const expandSet = (value: string): string[] => {
  const output: string[] = [];
  let index: number = ZERO;
  while (index < value.length) {
    const element: { readonly chars: string[]; readonly consumed: number } = expandAt(value, index);
    output.push(...element.chars);
    index += element.consumed;
  }
  return output;
};

/** Builds the 8-bit set complement. @param set - Expanded source set. @returns Characters outside the set. */
export const complement = (set: DeepReadonly<string[]>): string[] => {
  const output: string[] = [];
  for (let code: number = ZERO; code < BYTE_COUNT; code += ONE) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) {
      output.push(char);
    }
  }
  return output;
};
