import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

interface LineReference {
  readonly label: string;
  readonly line: number;
}

const BACKSLASH = '\\';

const DOUBLE_QUOTE = '"';

const ESCAPE_SEQUENCE_WIDTH = 2;

const SINGLE_QUOTE = "'";

const ESCAPES: ReadonlyMap<string, string> = new Map<string, string>([
  ['"', '"'],
  ['\\', '\\'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
]);

const WHITESPACE: RegExp = /\s/u;

/**
 * Parses quoted and unquoted env-file values with strict validation rules.
 */
export class EnvFileValueParser {
  /**
   * Handles the invalid line operation.
   *
   * @param at The at input.
   * @param detail The detail input.
   * @returns The resulting value.
   */
  public static invalidLine(at: Ro<LineReference>, detail: string): FsError {
    return new FsError(`${at.label}: line ${String(at.line)}: ${detail}`, 'invalid');
  }

  /**
   * Parses the value.
   *
   * @param label The label input.
   * @param line The line input.
   * @param raw The raw input.
   * @returns The resulting value.
   */
  public static parseValue(label: string, line: number, raw: string): string {
    const at: LineReference = { label, line };
    if (raw.startsWith(SINGLE_QUOTE)) {
      return EnvFileValueParser.parseSingleQuoted(at, raw);
    }
    if (raw.startsWith(DOUBLE_QUOTE)) {
      return EnvFileValueParser.parseDoubleQuoted(at, raw);
    }
    return EnvFileValueParser.parseUnquoted(raw);
  }

  /**
   * Asserts the trailing.
   *
   * @param at The at input.
   * @param tail The tail input.
   */
  private static assertTrailing(at: Ro<LineReference>, tail: string): void {
    const rest: string = tail.trimStart();
    if (rest.length > CollectionSizes.empty && !rest.startsWith('#')) {
      throw EnvFileValueParser.invalidLine(at, 'unexpected characters after a quoted value.');
    }
  }

  /**
   * Handles the decode escape operation.
   *
   * @param escaped The escaped input.
   * @param at The at input.
   * @returns The resulting value.
   */
  private static decodeEscape(escaped: string, at: Ro<LineReference>): string {
    const mapped: string | undefined = ESCAPES.get(escaped);
    if (typeof mapped === 'undefined') {
      throw EnvFileValueParser.invalidLine(
        at,
        'unsupported escape sequence in a double-quoted value.',
      );
    }
    return mapped;
  }

  /**
   * Parses the double quoted.
   *
   * @param at The at input.
   * @param raw The raw input.
   * @returns The resulting value.
   */
  private static parseDoubleQuoted(at: Ro<LineReference>, raw: string): string {
    let rest: string = raw.slice(SequenceIndexes.next);
    let value: string = '';
    while (rest.length > CollectionSizes.empty) {
      const char: string = rest.charAt(SequenceIndexes.first);
      if (char === DOUBLE_QUOTE) {
        EnvFileValueParser.assertTrailing(at, rest.slice(SequenceIndexes.next));
        return value;
      }
      if (char !== BACKSLASH) {
        value += char;
        rest = rest.slice(SequenceIndexes.next);
        continue;
      }
      value += EnvFileValueParser.decodeEscape(rest.charAt(SequenceIndexes.next), at);
      rest = rest.slice(ESCAPE_SEQUENCE_WIDTH);
    }
    throw EnvFileValueParser.invalidLine(at, 'unterminated double-quoted value.');
  }

  /**
   * Parses the single quoted.
   *
   * @param at The at input.
   * @param raw The raw input.
   * @returns The resulting value.
   */
  private static parseSingleQuoted(at: Ro<LineReference>, raw: string): string {
    const close: number = raw.indexOf(SINGLE_QUOTE, SequenceIndexes.next);
    if (close === SequenceIndexes.notFound) {
      throw EnvFileValueParser.invalidLine(at, 'unterminated single-quoted value.');
    }
    EnvFileValueParser.assertTrailing(at, raw.slice(close + SequenceIndexes.next));
    return raw.slice(SequenceIndexes.next, close);
  }

  /**
   * Parses the unquoted.
   *
   * @param raw The raw input.
   * @returns The resulting value.
   */
  private static parseUnquoted(raw: string): string {
    let end: number = raw.length;
    for (let index: number = SequenceIndexes.first; index < raw.length; index += SequenceIndexes.next) {
      if (raw.charAt(index) !== '#') {
        continue;
      }
      if (index === SequenceIndexes.first || WHITESPACE.test(raw.charAt(index + SequenceIndexes.previous))) {
        end = index;
        break;
      }
    }
    return raw.slice(SequenceIndexes.first, end).trimEnd();
  }
}
