import { ByteUnits } from '@/core/byte-units.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NamedRegexMatcher } from '@/core/regex/named-regex-matcher.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const BACKSLASH = '\\';

const EMPTY_LIST: readonly string[] = [];

const NEGATIVE_BYTES_BOUNDARY = 0;

const NEGATIVE_SIGN = -1;

const NEWLINE = '\n';

const POSITIVE_SIGN = 1;

const SINGLE_DECIMAL_LIMIT = 10;

const SINGLE_DECIMAL_PLACES = 1;

const SIZE_PATTERN: RegExp = /^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu;

const SUFFIXES = 'KMGTPE';

const TAB = '\t';

const UNIT_MULTIPLIER_AT_BASE = 1;

/** Unicode-aware text, escape, line, and byte-size utilities using an injected regex-group helper. */
export class UnicodeTextUtilities {
  private readonly backslash: string = BACKSLASH;

  private readonly bytesPerKibibyte: number = ByteUnits.bytesPerKibibyte;

  private readonly emptyList: readonly string[] = EMPTY_LIST;

  private readonly newline: string = NEWLINE;

  private readonly regexGroups: Ro<NamedRegexGroups>;

  private readonly suffixes: string = SUFFIXES;

  private readonly tab: string = TAB;

  public constructor(regexGroups: Ro<NamedRegexGroups>) {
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
    let unit: number = SequenceIndexes.first;
    while (value >= this.bytesPerKibibyte && unit < units.length + SequenceIndexes.previous) {
      value /= this.bytesPerKibibyte;
      unit += SequenceIndexes.next;
    }
    const sign: string = bytes < NEGATIVE_BYTES_BOUNDARY ? '-' : '';
    if (unit === SequenceIndexes.first) {
      return `${sign}${String(Math.trunc(value))}`;
    }
    const shown: string = value < SINGLE_DECIMAL_LIMIT
      ? value.toFixed(SINGLE_DECIMAL_PLACES)
      : String(Math.trunc(value));
    return `${sign}${shown}${String(units[unit])}`;
  }

  public parseSize(value: string): number {
    if (value.length === CollectionSizes.empty) {
      throw new FsError('size is empty.', 'invalid');
    }
    const groups: Record<string, string> = this.parseSizeMatch(value.trim(), SIZE_PATTERN);

    const sign: number = groups.sign === '-' ? NEGATIVE_SIGN : POSITIVE_SIGN;

    const amount: number = Number(groups.number);

    const suffix: string = this.regexGroups.text(
      groups,
      'suffix',
      '',
    ).toUpperCase();
    return sign * Math.round(amount * this.sizeMultiplier(suffix));
  }

  public parseSizeMatch(value: string, pattern: Ro<RegExp>): Record<string, string> {
    return new NamedRegexMatcher(this.regexGroups).match(
      pattern,
      value,
      `Invalid size: ${value}`,
    );
  }

  public splitLines(input: string): string[] {
    if (input.length === CollectionSizes.empty) {
      return [];
    }
    const lines: string[] = input.split(this.newline);
    if (lines.length > CollectionSizes.empty && lines.at(SequenceIndexes.previous) === '') {
      lines.pop();
    }
    return lines;
  }

  private sizeMultiplier(suffix: string): number {
    const exponent: number = suffix === ''
      ? SequenceIndexes.first
      : this.suffixes.indexOf(suffix) + SequenceIndexes.next;
    return exponent === SequenceIndexes.first
      ? UNIT_MULTIPLIER_AT_BASE
      : this.bytesPerKibibyte ** exponent;
  }
}
