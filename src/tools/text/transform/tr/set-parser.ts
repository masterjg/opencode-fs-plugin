import { FsError } from '@/core/errors/fs-error.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const BYTE_COUNT = 256;

const CHARACTER_CLASS_DELIMITER_LENGTH = 2;

const DIGIT_END = 57;

const DIGIT_START = 48;

const ESCAPE_SEQUENCE_LENGTH = 2;

const LOWER_END = 122;

const LOWER_START = 97;

const RANGE_END_OFFSET = 2;

const RANGE_SEQUENCE_LENGTH = 3;

const SINGLE_CHARACTER_LENGTH = 1;

const SPACE_END = 32;

const SPACE_START = 9;

const UPPER_END = 90;

const UPPER_START = 65;

interface ExpandedElement {
  readonly chars: string[];
  readonly consumed: number;
}

/**
 * Expands simple ranges, escapes, and POSIX-like tr character classes.
 */
export class SetParser {
  private readonly byteCount: number = BYTE_COUNT;

  private readonly digitEnd: number = DIGIT_END;

  private readonly digitStart: number = DIGIT_START;

  private readonly lowerEnd: number = LOWER_END;

  private readonly lowerStart: number = LOWER_START;

  private readonly nextCharacterOffset: number = SequenceIndexes.next;

  private readonly spaceEnd: number = SPACE_END;

  private readonly spaceStart: number = SPACE_START;

  private readonly upperEnd: number = UPPER_END;

  private readonly upperStart: number = UPPER_START;

  /**
   * Handles the complement operation.
   *
   * @param set The set input.
   * @returns The resulting value.
   */
  public complement(set: readonly string[]): string[] {
    const output: string[] = [];
    for (let code: number = SequenceIndexes.first; code < this.byteCount; code += SequenceIndexes.next) {
      const char: string = String.fromCharCode(code);
      if (!set.includes(char)) {
        output.push(char);
      }
    }
    return output;
  }

  /**
   * Handles the expand operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public expand(value: string): string[] {
    const output: string[] = [];
    let index: number = SequenceIndexes.first;
    while (index < value.length) {
      const element: ExpandedElement = this.expandAt(value, index);
      output.push(...element.chars);
      index += element.consumed;
    }
    return output;
  }

  /**
   * Handles the character class operation.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  private characterClass(name: string): string[] {
    const ranges: Record<string, [number, number]> = {
      alpha: [this.upperStart, this.lowerEnd],
      digit: [this.digitStart, this.digitEnd],
      lower: [this.lowerStart, this.lowerEnd],
      space: [this.spaceStart, this.spaceEnd],
      upper: [this.upperStart, this.upperEnd],
    };
    const range: [number, number] | undefined = ranges[name];
    if (typeof range === 'undefined') {
      throw new FsError(`Unknown character class: ${name}`, 'invalid');
    }
    const [start, end] = range;
    const output: string[] = [];
    for (let code: number = start; code <= end; code += SequenceIndexes.next) {
      if (name === 'alpha' && code > this.upperEnd && code < this.lowerStart) {
        continue;
      }
      output.push(String.fromCharCode(code));
    }
    return output;
  }

  /**
   * Handles the escape at operation.
   *
   * @param value The value input.
   * @param index The index input.
   * @returns The resulting value.
   */
  private escapeAt(value: string, index: number): string {
    const next: string | undefined = value[index + this.nextCharacterOffset];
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
  }

  /**
   * Handles the expand at operation.
   *
   * @param value The value input.
   * @param index The index input.
   * @returns The resulting value.
   */
  private expandAt(value: string, index: number): ExpandedElement {
    const char: string = value.charAt(index);
    if (char === '\\') {
      return { chars: [this.escapeAt(value, index)], consumed: ESCAPE_SEQUENCE_LENGTH };
    }
    if (char === '[' && value[index + SequenceIndexes.next] === ':') {
      const end: number = value.indexOf(':]', index + CHARACTER_CLASS_DELIMITER_LENGTH);
      if (end < SequenceIndexes.first) {
        throw new FsError('unterminated character class.', 'invalid');
      }
      return {
        chars: this.characterClass(value.slice(index + CHARACTER_CLASS_DELIMITER_LENGTH, end)),
        consumed: end + CHARACTER_CLASS_DELIMITER_LENGTH - index,
      };
    }
    if (value[index + SequenceIndexes.next] === '-' && typeof value[index + RANGE_END_OFFSET] !== 'undefined') {
      const start: number = Number(value.codePointAt(index));
      const end: number = Number(value.codePointAt(index + RANGE_END_OFFSET));
      return { chars: this.expandRange(start, end), consumed: RANGE_SEQUENCE_LENGTH };
    }
    return { chars: [char], consumed: SINGLE_CHARACTER_LENGTH };
  }

  /**
   * Handles the expand range operation.
   *
   * @param start The start input.
   * @param end The end input.
   * @returns The resulting value.
   */
  private expandRange(start: number, end: number): string[] {
    if (end < start) {
      throw new FsError('invalid set range.', 'invalid');
    }
    const output: string[] = [];
    for (let code: number = start; code <= end; code += this.nextCharacterOffset) {
      output.push(String.fromCodePoint(code));
    }
    return output;
  }
}
