import type {
  PairwiseFactor,
  PairwiseRow,
} from './pairwise.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic1 } from '../magic-numbers.js';

export interface PairExpectation {
  readonly left: Readonly<PairwiseFactor>;
  readonly leftValue: unknown;
  readonly right: Readonly<PairwiseFactor>;
  readonly rightValue: unknown;
}

/** Checks whether a generated row covers one expected value pair. */
export const rowCovers = function rowCovers(row: PairwiseRow, expected: DeepReadonly<PairExpectation>): boolean {
  return JSON.stringify(row[expected.left.name]) === JSON.stringify(expected.leftValue)
    && JSON.stringify(row[expected.right.name]) === JSON.stringify(expected.rightValue);
};

/** Asserts every value pair for two factors appears in at least one row. */
export const assertFactorPairs = function assertFactorPairs(
  left: Readonly<PairwiseFactor>,
  right: Readonly<PairwiseFactor>,
  rows: readonly PairwiseRow[],
): void {
  for (const leftValue of left.values) {
    for (const rightValue of right.values) {
      const expected: PairExpectation = {
        left,
        leftValue,
        right,
        rightValue,
      };
      const covered: boolean = rows.some((row: PairwiseRow): boolean => rowCovers(row, expected));
      expect(covered, `${left.name}=${JSON.stringify(leftValue)} x ${right.name}=${JSON.stringify(rightValue)}`).toBe(
        true,
      );
    }
  }
};

/** Verifies that every value pair appears in at least one generated row. */
export const assertPairCoverage = (factors: readonly PairwiseFactor[], rows: readonly PairwiseRow[]): void => {
  for (const [index, left] of factors.entries()) {
    for (const right of factors.slice(index + magic1)) {
      assertFactorPairs(
        left,
        right,
        rows,
      );
    }
  }
};
