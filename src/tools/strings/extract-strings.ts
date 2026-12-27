import type { Buf } from '@/core/support/readonly/buf.js';
import type { StringExtractor } from './string-extractor.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEWLINE = '\n';

/** Extracts printable ASCII runs of at least the requested length. */
export class ExtractStrings implements StringExtractor {
  private readonly newline: string = NEWLINE;

  private readonly zero: number = ZERO;

  /** Extracts printable runs and joins them with newlines. */
  public extract(data: Buf, minLength: number): string {
    const text: string = data.toString('latin1');
    const matches: RegExpMatchArray | null = text.match(
      new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu'),
    );
    const found: string[] = matches ?? [];
    return found.length === this.zero ? '' : `${found.join(this.newline)}${this.newline}`;
  }
}
