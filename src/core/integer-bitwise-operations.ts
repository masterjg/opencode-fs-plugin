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

/**
 * Integer bitwise operations without JavaScript bitwise syntax.
 */
export class IntegerBitwiseOperations {
  private readonly binaryRadix: number = NumberRadices.binary;

  private readonly bitSet: number = BIT_SET;

  private readonly noRemainingBits: number = NO_REMAINING_BITS;

  /**
   * Handles the and operation.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  public and(left: number, right: number): number {
    return this.foldBits({
      left,
      operation: 'and',
      right,
    });
  }

  /**
   * Handles the complement operation.
   *
   * @param value The value input.
   * @param mask The mask input.
   * @returns The resulting value.
   */
  public complement(value: number, mask: number): number {
    return mask - this.and(value, mask);
  }

  /**
   * Handles the or operation.
   *
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  public or(left: number, right: number): number {
    const operation: BitwiseOperation = 'or';
    return this.foldBits({
      left,
      operation,
      right,
    });
  }

  /**
   * Handles the shift right operation.
   *
   * @param value The value input.
   * @param bits The bits input.
   * @returns The resulting value.
   */
  public shiftRight(value: number, bits: number): number {
    const scale: number = this.binaryRadix ** bits;
    return Math.floor(value / scale);
  }

  /**
   * Handles the fold bits operation.
   *
   * @param fold The fold input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the keep bit operation.
   *
   * @param operation The operation input.
   * @param leftBit The left bit input.
   * @param rightBit The right bit input.
   * @returns The resulting value.
   */
  private keepBit(operation: BitwiseOperation, leftBit: number, rightBit: number): boolean {
    return operation === 'and'
      ? leftBit === this.bitSet && rightBit === this.bitSet
      : leftBit === this.bitSet || rightBit === this.bitSet;
  }

  /**
   * Handles the should continue operation.
   *
   * @param operation The operation input.
   * @param firstValue The first value input.
   * @param secondValue The second value input.
   * @returns The resulting value.
   */
  private shouldContinue(operation: BitwiseOperation, firstValue: number, secondValue: number): boolean {
    return operation === 'and'
      ? firstValue > this.noRemainingBits && secondValue > this.noRemainingBits
      : firstValue > this.noRemainingBits || secondValue > this.noRemainingBits;
  }
}
