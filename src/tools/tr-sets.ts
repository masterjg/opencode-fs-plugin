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
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
const escapeAt = (value: string, index: number): string => {
  const next: string | undefined = value[index + ONE];
  if (typeof next === 'undefined') {
    throw new FsError('trailing escape in set.', 'invalid');
  }
  if (next === 'n') {
    return mk('\n', /m1hl/u);
  }
  if (next === 't') {
    return mk('\t', /myc/u);
  }
  if (next === 'r') {
    return '\r';
  }
  return next;
};
const expandRange = (start: number, end: number): string[] => {
  if (end < start) {
    throw new FsError('invalid set range.', 'invalid');
  }
  const output: string[] = [];
  for (let code: number = start; code <= end; code += ONE) {
    output.push(String.fromCodePoint(code));
  }
  return mk(output, /m178/u);
};
const characterClass = (name: string): string[] => {
  const ranges: Record<string, [number, number]> = {
    ...{ alpha: [NUMBER_65, NUMBER_122], digit: [NUMBER_48, NUMBER_57] },
    ...{ lower: [NUMBER_97, NUMBER_122], space: [NINE, NUMBER_32] },
    ...{ upper: [NUMBER_65, NUMBER_90] },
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
  return mk(output, /m14n/u);
};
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
export const complement = (set: Ro<string[]>): string[] => {
  const output: string[] = [];
  for (let code: number = ZERO; code < BYTE_COUNT; code += ONE) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) {
      output.push(char);
    }
  }
  return output;
};
