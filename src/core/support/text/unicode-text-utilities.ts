import { FsError } from '../errors/fs-error.js';
import { KIBIBYTE } from '../numbers/kibibyte.js';
import { ONE } from '../numbers/one.js';
import type { RegexGroups } from '../regex/regex-groups.js';
import type { Ro } from '../readonly/ro.js';
import { TEN } from '../numbers/ten.js';
import type { TextUtilities } from './text-utilities.js';
import { ZERO } from '../numbers/zero.js';

const BACKSLASH = '\\';
const EMPTY_LIST: readonly string[] = [];
const NEWLINE = '\n';
const SIZE_PATTERN: RegExp = /^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu;
const SUFFIXES = 'KMGTPE';
const TAB = '\t';

/** Unicode-aware text, escape, line, and byte-size utilities using an injected regex-group helper. */
export class UnicodeTextUtilities implements TextUtilities {
  private readonly backslash: string = BACKSLASH;

  private readonly emptyList: readonly string[] = EMPTY_LIST;

  private readonly kibibyte: number = KIBIBYTE;

  private readonly newline: string = NEWLINE;

  private readonly one: number = ONE;

  private readonly regexGroups: Ro<RegexGroups>;

  private readonly suffixes: string = SUFFIXES;

  private readonly tab: string = TAB;

  private readonly ten: number = TEN;

  private readonly zero: number = ZERO;

  public constructor(regexGroups: Ro<RegexGroups>) {
    this.regexGroups = regexGroups;
  }

  public codePointLength(text: string): number {
    return this.codePoints(text).length;
  }

  public codePoints(text: string): string[] {
    const result: string[] = [...this.emptyList];
    for (const character of text) {
      result.push(character);
    }
    return result;
  }

  public decodeCharEscape(escaped: string): string {
    if (escaped === 'n') {
      return this.newline;
    }
    if (escaped === 't') {
      return this.tab;
    }
    if (escaped === this.backslash) {
      return this.backslash;
    }
    return `${this.backslash}${escaped}`;
  }

  public humanSize(bytes: number): string {
    const units: readonly string[] = [
      'B',
      'K',
      'M',
      'G',
      'T',
      'P',
      'E',
    ];
    let value: number = Math.abs(bytes);
    let unit: number = this.zero;
    while (value >= this.kibibyte && unit < units.length - this.one) {
      value /= this.kibibyte;
      unit += this.one;
    }
    const sign: string = bytes < this.zero ? '-' : '';
    if (unit === this.zero) {
      return `${sign}${String(Math.trunc(value))}`;
    }
    const shown: string = value < this.ten ? value.toFixed(this.one) : String(Math.trunc(value));
    return `${sign}${shown}${String(units[unit])}`;
  }

  public parseSize(value: string): number {
    if (value.length === this.zero) {
      throw new FsError('size is empty.', 'invalid');
    }
    const groups: Record<string, string> = this.parseSizeMatch(value.trim(), SIZE_PATTERN);
    const sign: number = groups.sign === '-' ? -this.one : this.one;
    const amount: number = Number(groups.number);
    const suffix: string = this.regexGroups.text(
      groups,
      'suffix',
      '',
    ).toUpperCase();
    return sign * Math.round(amount * this.sizeMultiplier(suffix));
  }

  public parseSizeMatch(value: string, pattern: Ro<RegExp>): Record<string, string> {
    const match: RegExpExecArray | null = pattern.exec(value);
    if (match === null) {
      throw new FsError(`Invalid size: ${value}`, 'invalid');
    }
    return this.regexGroups.match(match);
  }

  public splitLines(input: string): string[] {
    if (input.length === this.zero) {
      return [];
    }
    const lines: string[] = input.split(this.newline);
    if (lines.length > this.zero && lines.at(-this.one) === '') {
      lines.pop();
    }
    return lines;
  }

  private sizeMultiplier(suffix: string): number {
    const exponent: number = suffix === '' ? this.zero : this.suffixes.indexOf(suffix) + this.one;
    return exponent === this.zero ? this.one : this.kibibyte ** exponent;
  }
}
