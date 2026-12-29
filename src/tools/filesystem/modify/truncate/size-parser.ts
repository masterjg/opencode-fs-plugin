import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

import { ZERO } from '@/core/support/numbers/digits/zero.js';

const NEGATIVE_ONE: number = -ONE;

/** Parses absolute and relative truncate size strings. */
export class TruncateSizeParser {
  private readonly text: Ro<UnicodeTextUtilities>;

  public constructor(text: Ro<UnicodeTextUtilities>) {
    this.text = text;
  }

  public resolve(
    current: number,
    referenceSize: number,
    size: string | undefined,
  ): number {
    if (typeof size === 'undefined') {
      return referenceSize;
    }
    const first: string = size.slice(ZERO, ONE);
    const signed: boolean = first === '+' || first === '-';
    const sign: number = first === '-' ? NEGATIVE_ONE : ONE;
    const magnitude: number = this.text.parseSize(signed ? size.slice(ONE) : size);
    const delta: number = sign * magnitude;
    return signed ? current + delta : magnitude;
  }
}
