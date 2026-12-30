import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';
import type { Counts as WcCounts } from '@/tools/text/read/wc/counts.js';

const NEWLINE = '\n';

const WORD_SEPARATOR: RegExp = /\s+/u;

/**
 * Computes line, word, byte, character, and max-line counts.
 */
export class CountWc {
  private readonly newline: string = NEWLINE;

  private readonly textUtilities: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  private readonly wordSeparator: RegExp = WORD_SEPARATOR;

  /**
   * Counts all wc metrics for a buffer.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public count(data: Buf): WcCounts {
    const text: string = data.toString('utf8');
    const rows: string[] = text.split(this.newline);
    const lines: number = text.length === CollectionSizes.empty
      ? CollectionSizes.empty
      : rows.length - (text.endsWith(this.newline) ? SequenceIndexes.next : CollectionSizes.empty);
    const trimmed: string = text.trim();
    const words: number = trimmed.length === CollectionSizes.empty
      ? CollectionSizes.empty
      : trimmed.split(this.wordSeparator).length;
    const maxLine: number = rows.reduce(
      (max: number, line: string): number => Math.max(max, this.textUtilities.codePointLength(line)),
      CollectionSizes.empty,
    );
    return {
      bytes: data.length,
      chars: this.textUtilities.codePointLength(text),
      lines,
      maxLine,
      words,
    };
  }
}
