import type { Buf } from '@/core/support/readonly/buf.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import type { WcCountComputer } from './wc-count-computer.js';
import type { WcCounts } from './wc-counts.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEWLINE = '\n';
const WORD_SEPARATOR: RegExp = /\s+/u;

/** Computes line, word, byte, character, and max-line counts. */
export class CountWc implements WcCountComputer {
  private readonly newline: string = NEWLINE;

  private readonly one: number = ONE;

  private readonly textUtilities: TextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  private readonly wordSeparator: RegExp = WORD_SEPARATOR;

  private readonly zero: number = ZERO;

  /** Counts all wc metrics for a buffer. */
  public count(data: Buf): WcCounts {
    const text: string = data.toString('utf8');
    const rows: string[] = text.split(this.newline);
    const lines: number = text.length === this.zero
      ? this.zero
      : rows.length - (text.endsWith(this.newline) ? this.one : this.zero);
    const trimmed: string = text.trim();
    const words: number = trimmed.length === this.zero
      ? this.zero
      : trimmed.split(this.wordSeparator).length;
    const maxLine: number = rows.reduce(
      (max: number, line: string): number => Math.max(max, this.textUtilities.codePointLength(line)),
      this.zero,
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
