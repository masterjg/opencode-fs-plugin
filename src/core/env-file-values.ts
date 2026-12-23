import {
  ONE,
  TWO,
  ZERO,
} from './numbers.js';
import { FsError } from './errors.js';
import { NO_VALUE } from './absent.js';

/** Escape sequences accepted inside a double-quoted value. */
const DOUBLE_QUOTE_ESCAPES: ReadonlyMap<string, string> = new Map([
  ['"', '"'],
  ['\\', '\\'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
]);

/**
 * Builds a line-numbered invalid-value error without echoing the input.
 * @param label - Source name prefixed to the message.
 * @param line - Offending line position.
 * @param detail - Non-sensitive reason text.
 * @returns The error to throw.
 */
export const invalidLine = (
  label: string,
  line: number,
  detail: string,
): FsError => new FsError(`${label}: line ${String(line)}: ${detail}`, 'invalid');

/**
 * A quoted value may be followed only by whitespace and an optional comment.
 * @param at - Source label and line of the quoted value.
 * @param tail - Characters after the closing quote.
 * @returns Nothing; throws on non-comment trailing text.
 */
const assertTrailing = (at: { readonly label: string; readonly line: number }, tail: string): void => {
  const rest: string = tail.trimStart();
  if (rest.length > ZERO && !rest.startsWith('#')) {
    throw invalidLine(
      at.label,
      at.line,
      'unexpected characters after a quoted value.',
    );
  }
};

/**
 * Reads a single-quoted value up to the next single quote.
 * @param label - Name of the configured source.
 * @param line - Line holding the single-quoted value.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unquoted value.
 */
const parseSingleQuoted = (label: string, line: number, raw: string): string => {
  const close: number = raw.indexOf("'", ONE);
  if (close < ZERO) {
    throw invalidLine(
      label,
      line,
      'unterminated single-quoted value.',
    );
  }
  assertTrailing({ label, line }, raw.slice(close + ONE));
  return raw.slice(ONE, close);
};

/**
 * Decodes one escape character after a backslash.
 * @param escaped - Character after the backslash.
 * @param label - Name of the configured source.
 * @param line - Line holding the escape.
 * @returns The decoded text.
 */
const decodeEscape = (escaped: string, label: string, line: number): string => {
  const mapped: string | undefined = escaped === '' ? NO_VALUE : DOUBLE_QUOTE_ESCAPES.get(escaped);
  if (typeof mapped === 'undefined') {
    throw invalidLine(
      label,
      line,
      'unsupported escape sequence in a double-quoted value.',
    );
  }
  return mapped;
};

/**
 * Reads a double-quoted value, applying the supported escape sequences.
 * @param label - Description shown when decoding fails.
 * @param line - Position of the double-quoted line.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unescaped value.
 */
const parseDoubleQuoted = (label: string, line: number, raw: string): string => {
  let rest: string = raw.slice(ONE);
  let value: string = '';
  while (rest.length > ZERO) {
    const char: string = rest.charAt(ZERO);
    if (char === '"') {
      assertTrailing({ label, line }, rest.slice(ONE));
      return value;
    }
    if (char !== '\\') {
      value += char;
      rest = rest.slice(ONE);
      continue;
    }
    value += decodeEscape(
      rest.charAt(ONE),
      label,
      line,
    );
    rest = rest.slice(TWO);
  }
  throw invalidLine(
    label,
    line,
    'unterminated double-quoted value.',
  );
};

/**
 * An unquoted value ends at `#` when the `#` starts the value or follows
 * whitespace; otherwise `#` is literal. Surrounding whitespace is trimmed.
 * @param raw - Unquoted value text.
 * @returns The trimmed value before any comment.
 */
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

/**
 * Dispatches a value to its single-quoted, double-quoted, or bare parser.
 * @param label - Origin identifier for errors.
 * @param line - Source line offset of this value.
 * @param raw - Value text after the equals sign.
 * @returns The parsed value.
 */
export const parseValue = (label: string, line: number, raw: string): string => {
  if (raw.startsWith("'")) {
    return parseSingleQuoted(
      label,
      line,
      raw,
    );
  }
  if (raw.startsWith('"')) {
    return parseDoubleQuoted(
      label,
      line,
      raw,
    );
  }
  return parseUnquoted(raw);
};
