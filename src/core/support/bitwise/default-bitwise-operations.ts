import type { BitwiseOperations } from './bitwise-operations.js';
import { ONE } from '../numbers/one.js';
import type { Ro } from '../readonly/ro.js';
import { TWO } from '../numbers/two.js';
import { ZERO } from '../numbers/zero.js';

type BitwiseOperation = 'and' | 'or';

interface BitwiseFold {
  readonly left: number;
  readonly operation: BitwiseOperation;
  readonly right: number;
}

/** Default bitwise implementation without JavaScript bitwise syntax. */
export class DefaultBitwiseOperations implements BitwiseOperations {
  private readonly one: number = ONE;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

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
    const scale: number = this.two ** bits;
    return Math.floor(value / scale);
  }

  private foldBits(fold: Ro<BitwiseFold>): number {
    let firstValue: number = fold.left;
    let secondValue: number = fold.right;
    let result: number = this.zero;
    let place: number = this.one;
    while (this.shouldContinue(
      fold.operation,
      firstValue,
      secondValue,
    )) {
      if (this.keepBit(
        fold.operation,
        firstValue % this.two,
        secondValue % this.two,
      )) {
        result += place;
      }
      firstValue = Math.floor(firstValue / this.two);
      secondValue = Math.floor(secondValue / this.two);
      place *= this.two;
    }
    return result;
  }

  private keepBit(operation: BitwiseOperation, leftBit: number, rightBit: number): boolean {
    return operation === 'and'
      ? leftBit === this.one && rightBit === this.one
      : leftBit === this.one || rightBit === this.one;
  }

  private shouldContinue(operation: BitwiseOperation, firstValue: number, secondValue: number): boolean {
    return operation === 'and'
      ? firstValue > this.zero && secondValue > this.zero
      : firstValue > this.zero || secondValue > this.zero;
  }
}
