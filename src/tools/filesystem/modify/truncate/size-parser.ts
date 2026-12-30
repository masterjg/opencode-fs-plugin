import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const NEGATIVE_SIGN: number = -1;

const POSITIVE_SIGN: number = 1;

/**
 * Parses absolute and relative truncate size strings.
 */
export class SizeParser {
  private readonly text: Ro<UnicodeTextUtilities>;

  /**
   * Creates the size parser instance.
   *
   * @param text The text input.
   */
  public constructor(text: Ro<UnicodeTextUtilities>) {
    this.text = text;
  }

  /**
   * Resolves the configured value.
   *
   * @param current The current input.
   * @param referenceSize The reference size input.
   * @param size The size input.
   * @returns The resulting value.
   */
  public resolve(
    current: number,
    referenceSize: number,
    size: string | undefined,
  ): number {
    if (typeof size === 'undefined') {
      return referenceSize;
    }
    const first: string = size.slice(SequenceIndexes.first, SequenceIndexes.next);
    const signed: boolean = first === '+' || first === '-';
    const sign: number = first === '-' ? NEGATIVE_SIGN : POSITIVE_SIGN;
    const magnitude: number = this.text.parseSize(signed ? size.slice(SequenceIndexes.next) : size);
    const delta: number = sign * magnitude;
    return signed ? current + delta : magnitude;
  }
}
