import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One factor and the values a pairwise row may assign. */
export interface PairwiseFactor {
  readonly name: string;
  readonly values: readonly unknown[];
}

/** One generated combination. */
export type PairwiseRow = Readonly<Record<string, unknown>>;

/** A required value pair. */
type Pair = Readonly<{
  left: string;
  leftValue: unknown;
  right: string;
  rightValue: unknown;
}>;

type Row = Readonly<Record<string, unknown>>;

/** Serializes a factor value into a comparison key. */
const keyOf = (value: unknown): string => {
  const absent: boolean = value === NO_VALUE;
  return absent ? 'undefined' : JSON.stringify(value);
};

/** Expands all value pairs between two factors. */
const pairValues = function pairValues(left: Readonly<PairwiseFactor>, right: Readonly<PairwiseFactor>): Pair[] {
  return left.values.flatMap((leftValue: unknown): Pair[] => right.values.map(
    (rightValue: unknown): Pair => ({ ...{ left: left.name, leftValue }, ...{ right: right.name, rightValue } }),
  ));
};

/** Expands required pairs across every factor pair. */
const pairsOf = function pairsOf(factors: readonly PairwiseFactor[]): Pair[] {
  return factors.flatMap((left: PairwiseFactor, index: number): Pair[] => {
    const others: readonly PairwiseFactor[] = factors.slice(index + mv('magic1'));
    return others.flatMap((right: PairwiseFactor): Pair[] => pairValues(left, right));
  });
};

const covers = (row: Row, pair: Readonly<Pair>): boolean => {
  const left: boolean = keyOf(row[pair.left]) === keyOf(pair.leftValue);
  const right: boolean = keyOf(row[pair.right]) === keyOf(pair.rightValue);
  return left && right;
};

const gain = (
  row: Row,
  factor: Readonly<PairwiseFactor>,
  value: unknown,
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): number => {
  const candidate: Record<string, unknown> = { ...row, [factor.name]: value };
  let score: number = 0;
  for (const index of pending) {
    const pair: Pair | undefined = pairs[index];
    if (pair !== NO_VALUE && covers(candidate, pair)) {
      score += mv('magic1');
    }
  }
  return score;
};

const choose = function choose(
  row: Row,
  factor: Readonly<PairwiseFactor>,
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): unknown {
  let best: unknown = factor.values[mv('magic0')];
  let bestScore: number = -1;
  for (const value of factor.values) {
    const score: number = gain(
      row,
      factor,
      value,
      pairs,
      pending,
    );
    if (score > bestScore) {
      bestScore = score;
      best = value;
    }
  }
  return best;
};

const build = (
  seed: Readonly<Pair>,
  factors: readonly PairwiseFactor[],
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): Record<string, unknown> => {
  const row: Record<string, unknown> = { [seed.left]: seed.leftValue, [seed.right]: seed.rightValue };
  for (const factor of factors) {
    if (row[factor.name] === NO_VALUE) {
      row[factor.name] = choose(
        row,
        factor,
        pairs,
        pending,
      );
    }
  }
  return row;
};

const remove = (
  row: Row,
  pairs: readonly Pair[],
  pending: DeepReadonly<Set<number>>,
): void => {
  for (const index of [...pending]) {
    const pair: Pair | undefined = pairs[index];
    if (pair !== NO_VALUE && covers(row, pair)) {
      pending.delete(index);
    }
  }
};

/** Takes the first still-pending pair as a seed. */
const seedPair = (pairs: readonly Pair[], pending: DeepReadonly<ReadonlySet<number>>): Pair => {
  const first: number | undefined = pending.values().next().value;
  const pair: Pair | undefined = first === NO_VALUE ? NO_VALUE : pairs[first];
  return pair ?? ((): never => {
    throw new Error('pairwise covering array has no pending pair');
  })();
};

/** Generates a deterministic pairwise covering array. */
export const pairwiseRows = function pairwiseRows(factors: readonly PairwiseFactor[]): PairwiseRow[] {
  const pairs: readonly Pair[] = pairsOf(factors);
  const pending: Set<number> = new Set(pairs.keys());
  const rows: PairwiseRow[] = [];
  while (pending.size > mv('magic0')) {
    const row: Record<string, unknown> = build(
      seedPair(pairs, pending),
      factors,
      pairs,
      pending,
    );
    remove(
      row,
      pairs,
      pending,
    );
    rows.push(row);
  }
  return rows;
};
