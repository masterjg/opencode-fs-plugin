import { magic0, magic1 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One factor and the values a pairwise row may assign. */
export interface PairwiseFactor {
  readonly name: string;
  readonly values: readonly unknown[];
}

/** One generated combination. */
export type PairwiseRow = Readonly<Record<string, unknown>>;

/** A required value pair. */
interface Pair {
  readonly left: string;
  readonly leftValue: unknown;
  readonly right: string;
  readonly rightValue: unknown;
}

/** Serializes a factor value into a comparison key. */
const keyOf = (value: unknown): string => {
  if (value === NO_VALUE) {
    return 'undefined';
  }
  return JSON.stringify(value);
};

/** Expands all value pairs between two factors. */
const pairValues = function pairValues(left: Readonly<PairwiseFactor>, right: Readonly<PairwiseFactor>): Pair[] {
  const pairsFor = (leftValue: unknown): Pair[] => right.values.map(
    (rightValue: unknown): Pair => ({
      left: left.name,
      leftValue,
      right: right.name,
      rightValue,
    }),
  );
  return left.values.flatMap(pairsFor);
};

/** Expands required pairs across every factor pair. */
const pairsOf = function pairsOf(factors: readonly PairwiseFactor[]): Pair[] {
  const collect = (left: PairwiseFactor, index: number): Pair[] => {
    const others: readonly PairwiseFactor[] = factors.slice(index + magic1);
    return others.flatMap((right: PairwiseFactor): Pair[] => pairValues(left, right));
  };
  return factors.flatMap(collect);
};

const covers = function covers(row: Readonly<Record<string, unknown>>, pair: Pair): boolean {
  return keyOf(row[pair.left]) === keyOf(pair.leftValue) && keyOf(row[pair.right]) === keyOf(pair.rightValue);
};

const gain = (
  row: Readonly<Record<string, unknown>>,
  factor: PairwiseFactor,
  value: unknown,
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): number => {
  const candidate: Record<string, unknown> = { ...row, [factor.name]: value };
  let score: number = 0;
  for (const index of pending) {
    const pair: Pair | undefined = pairs[index];
    if (pair !== NO_VALUE && covers(candidate, pair)) {
      score += magic1;
    }
  }
  return score;
};

const choose = (
  row: Readonly<Record<string, unknown>>,
  factor: PairwiseFactor,
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): unknown => {
  let best: unknown = factor.values[magic0];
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
  seed: Pair,
  factors: readonly PairwiseFactor[],
  pairs: readonly Pair[],
  pending: DeepReadonly<ReadonlySet<number>>,
): Record<string, unknown> => {
  const row: Record<string, unknown> = { [seed.left]: seed.leftValue, [seed.right]: seed.rightValue };
  for (const factor of factors) {
    if (row[factor.name] !== NO_VALUE) {
      continue;
    }
    row[factor.name] = choose(
      row,
      factor,
      pairs,
      pending,
    );
  }
  return row;
};

const remove = (
  row: Readonly<Record<string, unknown>>,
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
  if (first === NO_VALUE) {
    throw new Error('pairwise covering array has no pending pair');
  }
  const pair: Pair | undefined = pairs[first];
  if (pair !== NO_VALUE) {
    return pair;
  }
  throw new Error('pairwise covering array has no pending pair');
};

/** Generates a deterministic pairwise covering array. */
export const pairwiseRows = function pairwiseRows(factors: readonly PairwiseFactor[]): PairwiseRow[] {
  const pairs: readonly Pair[] = pairsOf(factors);
  const pending: Set<number> = new Set(pairs.keys());
  const rows: PairwiseRow[] = [];
  while (pending.size > magic0) {
    const seed: Pair = seedPair(pairs, pending);
    const row: Record<string, unknown> = build(
      seed,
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
