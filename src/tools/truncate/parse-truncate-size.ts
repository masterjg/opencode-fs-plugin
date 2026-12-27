import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import type { TruncateSizeResolver } from './truncate-size-resolver.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEGATIVE_ONE: number = -ONE;

/** Parses absolute and relative truncate size strings. */
export class TruncateSizeParser implements TruncateSizeResolver {
  private readonly text: Ro<TextUtilities>;

  public constructor(text: Ro<TextUtilities>) {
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
