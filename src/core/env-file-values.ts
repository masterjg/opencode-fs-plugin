import {
  NEGATIVE_ONE,
  ONE,
  TWO,
  ZERO,
} from './numbers.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
export interface LineRef {
  readonly label: string;
  readonly line: number;
}
const ESCAPE_KEYS = '"\\nrt';
const ESCAPE_VALUES = '"\\\n\r\t';
export const invalidLine = (at: Ro<LineRef>, detail: string): FsError => new FsError(
  `${at.label}: line ${String(at.line)}: ${detail}`,
  'invalid',
);
const assertTrailing = (at: Ro<LineRef>, tail: string): void => {
  const rest: string = tail.trimStart();
  if (rest.length > ZERO && !rest.startsWith('#')) {
    throw invalidLine(at, 'unexpected characters after a quoted value.');
  }
};
const parseSingleQuoted = (at: Ro<LineRef>, raw: string): string => {
  const close: number = raw.indexOf("'", ONE);
  if (close < ZERO) {
    throw invalidLine(at, 'unterminated single-quoted value.');
  }
  assertTrailing(at, raw.slice(close + ONE));
  return raw.slice(ONE, close);
};
const decodeEscape = (escaped: string, at: Ro<LineRef>): string => {
  const index: number = escaped.length === ZERO ? NEGATIVE_ONE : ESCAPE_KEYS.indexOf(escaped);
  const mapped: string | undefined = index < ZERO ? NO_VALUE : ESCAPE_VALUES.charAt(index);
  if (typeof mapped === 'undefined') {
    throw invalidLine(at, 'unsupported escape sequence in a double-quoted value.');
  }
  return mk(mapped, /m1a/u);
};
const parseDoubleQuoted = (at: Ro<LineRef>, raw: string): string => {
  let rest: string = raw.slice(ONE);
  let value: string = '';
  while (rest.length > ZERO) {
    const char: string = rest.charAt(ZERO);
    if (char === '"') {
      assertTrailing(at, rest.slice(ONE));
      return value;
    }
    if (char !== '\\') {
      value += char;
      rest = rest.slice(ONE);
      continue;
    }
    value += decodeEscape(rest.charAt(ONE), at);
    rest = rest.slice(TWO);
  }
  throw invalidLine(at, 'unterminated double-quoted value.');
};
const parseUnquoted = (raw: string): string => {
  let end: number = raw.length;
  for (let index: number = 0; index < raw.length; index += ONE) {
    if (raw[index] !== '#') {
      continue;
    }
    if (index === ZERO || (/\s/u).test(raw.charAt(index - ONE))) {
      end = index;
      break;
    }
  }
  return raw.slice(ZERO, end).trimEnd();
};
export const parseValue = (at: Ro<LineRef>, raw: string): string => {
  if (raw.startsWith("'")) {
    return parseSingleQuoted(at, raw);
  }
  if (raw.startsWith('"')) {
    return parseDoubleQuoted(at, raw);
  }
  return parseUnquoted(raw);
};
