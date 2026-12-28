import type { FindSizeMatching } from './find-size-matching.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SignedNumberMatcher } from './signed-number-matcher.js';
import type { SignedNumberMatching } from './signed-number-matching.js';
import { SIX } from '@/core/support/numbers/six.js';
import type { Stats } from 'node:fs';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

const SIZE_PATTERN: RegExp = /^(?<number>\d+(?:\.\d+)?)(?<unit>[cwbkMGTPE]?)$/u;

const SIZE_UNITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['b', KIBIBYTE / TWO],
  ['c', ONE],
  ['E', KIBIBYTE ** SIX],
  ['G', KIBIBYTE ** THREE],
  ['k', KIBIBYTE],
  ['M', KIBIBYTE ** TWO],
  ['P', KIBIBYTE ** FIVE],
  ['T', KIBIBYTE ** FOUR],
  ['w', TWO],
]);

/** Parses and evaluates GNU `-size` expressions against entry sizes. */
export class MatchFindSize implements FindSizeMatching {
  private readonly matcher: SignedNumberMatching = new SignedNumberMatcher();

  private readonly regexGroups: NamedRegexGroups;

  private readonly texts: TextUtilities;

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
    return Math.ceil(amount * (this.units.get(unit) ?? ONE));
  }
}
