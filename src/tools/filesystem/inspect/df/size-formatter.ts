import { ByteUnits } from '@/core/byte-units.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Formats byte counts as kibibytes or human-readable units.
 */
export class SizeFormatter {
  private readonly text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  /**
   * Formats bytes as a raw kibibyte count or a human-readable size.
   *
   * @param bytes The bytes input.
   * @param human The human input.
   * @returns The resulting value.
   */
  public format(bytes: number, human: boolean): string {
    if (human) {
      return this.text.humanSize(bytes);
    }
    return String(Math.ceil(bytes / ByteUnits.bytesPerKibibyte));
  }
}
