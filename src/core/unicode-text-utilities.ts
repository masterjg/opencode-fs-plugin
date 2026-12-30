import { ByteUnits } from '@/core/byte-units.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NamedRegexMatcher } from '@/core/regex/named-regex-matcher.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { UnicodeTextConstants } from '@/core/unicode-text-constants.js';

/**
 * Unicode-aware text, escape, line, and byte-size utilities using an injected regex-group helper.
 */
export class UnicodeTextUtilities {
  private readonly backslash: string = UnicodeTextConstants.backslash;

  private readonly bytesPerKibibyte: number = ByteUnits.bytesPerKibibyte;

  private readonly emptyList: readonly string[] = UnicodeTextConstants.emptyList;

  private readonly newline: string = UnicodeTextConstants.newline;

  private readonly regexGroups: Ro<NamedRegexGroups>;

  private readonly suffixes: string = UnicodeTextConstants.suffixes;

  private readonly tab: string = UnicodeTextConstants.tab;

  /**
   * Creates the unicode text utilities instance.
   *
   * @param regexGroups The regex groups input.
   */
  public constructor(regexGroups: Ro<NamedRegexGroups>) {
    this.regexGroups = regexGroups;
  }

  /**
   * Handles the code point length operation.
   *
   * @param text The text input.
   * @returns The resulting value.
   */
  public codePointLength(text: string): number {
    return this.codePoints(text).length;
  }

  /**
   * Handles the code points operation.
   *
   * @param text The text input.
   * @returns The resulting value.
   */
  public codePoints(text: string): string[] {
    const result: string[] = [...this.emptyList];
    for (const character of text) {
      result.push(character);
    }
    return result;
  }

  /**
   * Handles the decode char escape operation.
   *
   * @param escaped The escaped input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the human size operation.
   *
   * @param bytes The bytes input.
   * @returns The resulting value.
   */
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
    const sign: string = bytes < UnicodeTextConstants.negativeBytesBoundary ? '-' : '';
    if (unit === SequenceIndexes.first) {
      return `${sign}${String(Math.trunc(value))}`;
    }
    const shown: string = value < UnicodeTextConstants.singleDecimalLimit
      ? value.toFixed(UnicodeTextConstants.singleDecimalPlaces)
      : String(Math.trunc(value));
    return `${sign}${shown}${String(units[unit])}`;
  }

  /**
   * Parses the size.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public parseSize(value: string): number {
    if (value.length === CollectionSizes.empty) {
      throw new FsError('size is empty.', 'invalid');
    }
    const groups: Record<string, string> = this.parseSizeMatch(value.trim(), UnicodeTextConstants.sizePattern);
    const sign: number = groups.sign === '-' ? UnicodeTextConstants.negativeSign : UnicodeTextConstants.positiveSign;
    const amount: number = Number(groups.number);
    const suffix: string = this.regexGroups.text(
      groups,
      'suffix',
      '',
    ).toUpperCase();
    return sign * Math.round(amount * this.sizeMultiplier(suffix));
  }

  /**
   * Parses the size match.
   *
   * @param value The value input.
   * @param pattern The pattern input.
   * @returns The resulting value.
   */
  public parseSizeMatch(value: string, pattern: Ro<RegExp>): Record<string, string> {
    return new NamedRegexMatcher(this.regexGroups).match(
      pattern,
      value,
      `Invalid size: ${value}`,
    );
  }

  /**
   * Handles the split lines operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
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

  /**
   * Handles the size multiplier operation.
   *
   * @param suffix The suffix input.
   * @returns The resulting value.
   */
  private sizeMultiplier(suffix: string): number {
    const exponent: number = suffix === ''
      ? SequenceIndexes.first
      : this.suffixes.indexOf(suffix) + SequenceIndexes.next;
    return exponent === SequenceIndexes.first
      ? UnicodeTextConstants.unitMultiplierAtBase
      : this.bytesPerKibibyte ** exponent;
  }
}
