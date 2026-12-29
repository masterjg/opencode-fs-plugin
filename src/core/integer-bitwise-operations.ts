import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';

const ACCUMULATOR_START = 0;

const BIT_SET = 1;

const LOWEST_BIT_PLACE = 1;

const NO_REMAINING_BITS = 0;

type BitwiseOperation = 'and' | 'or';

interface BitwiseFold {
  readonly left: number;
  readonly operation: BitwiseOperation;
  readonly right: number;
}

/** Integer bitwise operations without JavaScript bitwise syntax. */
export class IntegerBitwiseOperations {
  private readonly binaryRadix: number = NumberRadices.binary;

  private readonly bitSet: number = BIT_SET;

  private readonly noRemainingBits: number = NO_REMAINING_BITS;

  public and(left: number, right: number): number {
    return this.foldBits({
      left,
      operation: 'and',
      right,
    });
  }

  public complement(value: number, mask: number): number {
    return mask - this.and(value, mask);
  }

  public or(left: number, right: number): number {
    const operation: BitwiseOperation = 'or';
    return this.foldBits({
      left,
      operation,
      right,
    });
  }

  public shiftRight(value: number, bits: number): number {
    const scale: number = this.binaryRadix ** bits;
    return Math.floor(value / scale);
  }

  private foldBits(fold: Ro<BitwiseFold>): number {
    let firstValue: number = fold.left;
    let secondValue: number = fold.right;
    let result: number = ACCUMULATOR_START;
    let place: number = LOWEST_BIT_PLACE;
    while (this.shouldContinue(
      fold.operation,
      firstValue,
      secondValue,
    )) {
      if (this.keepBit(
        fold.operation,
        firstValue % this.binaryRadix,
        secondValue % this.binaryRadix,
      )) {
        result += place;
      }
      firstValue = Math.floor(firstValue / this.binaryRadix);
      secondValue = Math.floor(secondValue / this.binaryRadix);
      place *= this.binaryRadix;
    }
    return result;
  }

  private keepBit(operation: BitwiseOperation, leftBit: number, rightBit: number): boolean {
    return operation === 'and'
      ? leftBit === this.bitSet && rightBit === this.bitSet
      : leftBit === this.bitSet || rightBit === this.bitSet;
  }

  private shouldContinue(operation: BitwiseOperation, firstValue: number, secondValue: number): boolean {
    return operation === 'and'
      ? firstValue > this.noRemainingBits && secondValue > this.noRemainingBits
      : firstValue > this.noRemainingBits || secondValue > this.noRemainingBits;
  }
}
