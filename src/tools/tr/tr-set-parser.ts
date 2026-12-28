import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import { THREE } from '@/core/support/numbers/three.js';
import type { TrSetExpansion } from './tr-set-expansion.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BYTE_COUNT = 256;
const DIGIT_END = 57;
const DIGIT_START = 48;
const LOWER_END = 122;
const LOWER_START = 97;
const SPACE_END = 32;
const SPACE_START = 9;
const UPPER_END = 90;
const UPPER_START = 65;

interface ExpandedElement {
  readonly chars: string[];
  readonly consumed: number;
}

/** Expands simple ranges, escapes, and POSIX-like tr character classes. */
export class TrSetParser implements TrSetExpansion {
  private readonly byteCount: number = BYTE_COUNT;

  private readonly digitEnd: number = DIGIT_END;

  private readonly digitStart: number = DIGIT_START;

  private readonly lowerEnd: number = LOWER_END;

  private readonly lowerStart: number = LOWER_START;

  private readonly one: number = ONE;

  private readonly spaceEnd: number = SPACE_END;

  private readonly spaceStart: number = SPACE_START;

  private readonly three: number = THREE;

  private readonly two: number = TWO;

  private readonly upperEnd: number = UPPER_END;

  private readonly upperStart: number = UPPER_START;

  private readonly zero: number = ZERO;

  public complement(set: readonly string[]): string[] {
    const output: string[] = [];
    for (let code: number = this.zero; code < this.byteCount; code += this.one) {
      const char: string = String.fromCharCode(code);
      if (!set.includes(char)) {
        output.push(char);
      }
    }
    return output;
  }

  public expand(value: string): string[] {
    const output: string[] = [];
    let index: number = this.zero;
    while (index < value.length) {
      const element: ExpandedElement = this.expandAt(value, index);
      output.push(...element.chars);
      index += element.consumed;
    }
    return output;
  }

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
    for (let code: number = start; code <= end; code += this.one) {
      if (name === 'alpha' && code > this.upperEnd && code < this.lowerStart) {
        continue;
      }
      output.push(String.fromCharCode(code));
    }
    return output;
  }

  private escapeAt(value: string, index: number): string {
    const next: string | undefined = value[index + this.one];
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

  private expandAt(value: string, index: number): ExpandedElement {
    const char: string = value.charAt(index);
    if (char === '\\') {
      return { chars: [this.escapeAt(value, index)], consumed: this.two };
    }
    if (char === '[' && value[index + this.one] === ':') {
      const end: number = value.indexOf(':]', index + this.two);
      if (end < this.zero) {
        throw new FsError('unterminated character class.', 'invalid');
      }
      return {
        chars: this.characterClass(value.slice(index + this.two, end)),
        consumed: end + this.two - index,
      };
    }
    if (value[index + this.one] === '-' && typeof value[index + this.two] !== 'undefined') {
      const start: number = Number(value.codePointAt(index));
      const end: number = Number(value.codePointAt(index + this.two));
      return { chars: this.expandRange(start, end), consumed: this.three };
    }
    return { chars: [char], consumed: this.one };
  }

  private expandRange(start: number, end: number): string[] {
    if (end < start) {
      throw new FsError('invalid set range.', 'invalid');
    }
    const output: string[] = [];
    for (let code: number = start; code <= end; code += this.one) {
      output.push(String.fromCodePoint(code));
    }
    return output;
  }
}
