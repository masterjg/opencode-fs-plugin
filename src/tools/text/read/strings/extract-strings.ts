import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';

const NEWLINE = '\n';

/**
 * Extracts printable ASCII runs of at least the requested length.
 */
export class ExtractStrings {
  private readonly newline: string = NEWLINE;

  /**
   * Extracts printable runs and joins them with newlines.
   *
   * @param data The data input.
   * @param minLength The min length input.
   * @returns The resulting value.
   */
  public extract(data: Buf, minLength: number): string {
    const text: string = data.toString('latin1');
    const matches: RegExpMatchArray | null = text.match(
      new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, 'gu'),
    );
    const found: string[] = matches ?? [];
    return found.length === CollectionSizes.empty ? '' : `${found.join(this.newline)}${this.newline}`;
  }
}
