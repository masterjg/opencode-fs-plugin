import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SizeFormatter } from '@/tools/df/size-formatter.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

/** Formats byte counts as kibibytes or human-readable units. */
export class DfSizeFormatter implements SizeFormatter {
  private readonly text: TextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  /** Formats bytes as a raw kibibyte count or a human-readable size. */
  public format(bytes: number, human: boolean): string {
    if (human) {
      return this.text.humanSize(bytes);
    }
    return String(Math.ceil(bytes / KIBIBYTE));
  }
}
