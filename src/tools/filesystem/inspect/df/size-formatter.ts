import { ByteUnits } from '@/core/support/byte-units.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

/** Formats byte counts as kibibytes or human-readable units. */
export class SizeFormatter {
  private readonly text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  /** Formats bytes as a raw kibibyte count or a human-readable size. */
  public format(bytes: number, human: boolean): string {
    if (human) {
      return this.text.humanSize(bytes);
    }
    return String(Math.ceil(bytes / ByteUnits.bytesPerKibibyte));
  }
}
