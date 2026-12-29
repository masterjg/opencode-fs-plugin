import { Digits } from '@/core/support/numbers/digits.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SignedNumberMatcher } from '../expressions/signed-number-matcher.js';
import type { Stats } from 'node:fs';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { Values } from '@/core/support/numbers/values.js';

const SIZE_PATTERN: RegExp = /^(?<number>\d+(?:\.\d+)?)(?<unit>[cwbkMGTPE]?)$/u;

const SIZE_UNITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['b', Values.kibibyte / Digits.two],
  ['c', Digits.one],
  ['E', Values.kibibyte ** Digits.six],
  ['G', Values.kibibyte ** Digits.three],
  ['k', Values.kibibyte],
  ['M', Values.kibibyte ** Digits.two],
  ['P', Values.kibibyte ** Digits.five],
  ['T', Values.kibibyte ** Digits.four],
  ['w', Digits.two],
]);

/** Parses and evaluates GNU `-size` expressions against entry sizes. */
export class FindSize {
  private readonly matcher: SignedNumberMatcher = new SignedNumberMatcher();

  private readonly regexGroups: NamedRegexGroups;

  private readonly texts: UnicodeTextUtilities;

  private readonly units: ReadonlyMap<string, number> = SIZE_UNITS;

  /** Creates a size matcher with default text utilities. */
  public constructor() {
    this.regexGroups = new NamedRegexGroups();
    this.texts = new UnicodeTextUtilities(this.regexGroups);
  }

  /** Matches a GNU `-size` expression against entry size in bytes. */
  public matches(stats: Ro<Stats>, expression: string): boolean {
    const parsed = this.matcher.split(expression);
    return this.matcher.compare(
      stats.size,
      parsed.sign,
      this.parseSize(parsed.body),
    );
  }

  /** Parses a size number and optional unit into rounded bytes. */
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
    return Math.ceil(amount * (this.units.get(unit) ?? Digits.one));
  }
}
