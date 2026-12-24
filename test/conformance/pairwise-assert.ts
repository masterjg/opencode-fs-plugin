import type { PairwiseFactor, PairwiseRow } from './pairwise.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

interface PairExpectation {
  readonly left: Readonly<PairwiseFactor>;
  readonly leftValue: unknown;
  readonly right: Readonly<PairwiseFactor>;
  readonly rightValue: unknown;
}

/** Checks whether a generated row covers one expected value pair. */
const rowCovers = (row: PairwiseRow, expected: DeepReadonly<PairExpectation>): boolean => {
  const left: boolean = JSON.stringify(row[expected.left.name]) === JSON.stringify(expected.leftValue);
  const right: boolean = JSON.stringify(row[expected.right.name]) === JSON.stringify(expected.rightValue);
  return left && right;
};

const assertPair = (
  left: Readonly<PairwiseFactor>,
  right: Readonly<PairwiseFactor>,
  rows: readonly PairwiseRow[],
): void => {
  for (const leftValue of left.values) {
    for (const rightValue of right.values) {
      const expected: PairExpectation = {
        left,
        leftValue,
        right,
        rightValue,
      };
      const covered: boolean = rows.some((row: PairwiseRow): boolean => rowCovers(row, expected));
      const message: string = `${left.name}=${JSON.stringify(leftValue)} x ${right.name}=${JSON.stringify(rightValue)}`;
      expect(covered, message).toBe(true);
    }
  }
};

/** Asserts every value pair for two factors appears in at least one row. */
const assertFactorPairs = assertPair;

/** Verifies that every value pair appears in at least one generated row. */
export const assertPairCoverage = (factors: readonly PairwiseFactor[], rows: readonly PairwiseRow[]): void => {
  for (const [index, left] of factors.entries()) {
    for (const right of factors.slice(index + mv('magic1'))) {
      assertFactorPairs(
        left,
        right,
        rows,
      );
    }
  }
};
