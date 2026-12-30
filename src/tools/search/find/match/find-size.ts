import { ByteUnits } from '@/core/byte-units.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
import type { Stats } from 'node:fs';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const SIZE_PATTERN: RegExp = /^(?<number>\d+(?:\.\d+)?)(?<unit>[cwbkMGTPE]?)$/u;

const BYTES_PER_BYTE_UNIT = 1;

const BYTES_PER_FIND_SIZE_BLOCK = 512;

const BYTES_PER_WORD = 2;

const BYTES_PER_EXBIBYTE = ByteUnits.bytesPerPebibyte * ByteUnits.bytesPerKibibyte;

const DEFAULT_SIZE_MULTIPLIER = 1;

const SIZE_UNITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['b', BYTES_PER_FIND_SIZE_BLOCK],
  ['c', BYTES_PER_BYTE_UNIT],
  ['E', BYTES_PER_EXBIBYTE],
  ['G', ByteUnits.bytesPerGibibyte],
  ['k', ByteUnits.bytesPerKibibyte],
  ['M', ByteUnits.bytesPerMebibyte],
  ['P', ByteUnits.bytesPerPebibyte],
  ['T', ByteUnits.bytesPerTebibyte],
  ['w', BYTES_PER_WORD],
]);

/**
 * Parses and evaluates GNU `-size` expressions against entry sizes.
 */
export class FindSize {
  private readonly matcher: SignedNumberMatcher = new SignedNumberMatcher();

  private readonly regexGroups: NamedRegexGroups;

  private readonly texts: UnicodeTextUtilities;

  private readonly units: ReadonlyMap<string, number> = SIZE_UNITS;

  /**
   * Creates a size matcher with default text utilities.
   */
  public constructor() {
    this.regexGroups = new NamedRegexGroups();
    this.texts = new UnicodeTextUtilities(this.regexGroups);
  }

  /**
   * Matches a GNU `-size` expression against entry size in bytes.
   *
   * @param stats The stats input.
   * @param expression The expression input.
   * @returns The resulting value.
   */
  public matches(stats: Ro<Stats>, expression: string): boolean {
    const parsed = this.matcher.split(expression);
    return this.matcher.compare(
      stats.size,
      parsed.sign,
      this.parseSize(parsed.body),
    );
  }

  /**
   * Parses a size number and optional unit into rounded bytes.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private parseSize(value: string): number {
    const groups: Record<string, string> = this.texts.parseSizeMatch(value, SIZE_PATTERN);
    const unit: string = this.regexGroups.text(
      groups,
      'unit',
      '',
    );
    const numberText: string = this.regexGroups.text(
      groups,
      'number',
      '0',
    );
    const amount: number = Number(numberText);
    return Math.ceil(amount * (this.units.get(unit) ?? DEFAULT_SIZE_MULTIPLIER));
  }
}
