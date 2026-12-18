import { magic0, magic1 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";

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

/**
 * Builds a stable key for one value.
 *
 * @param value - Factor value.
 * @returns Stable key.
 */
const keyOf = function keyOf(value: unknown): string {
  return value === NO_VALUE ? "undefined" : JSON.stringify(value);
};

/**
 * Builds every required value pair for two factors.
 *
 * @param left - Left factor.
 * @param right - Right factor.
 * @returns Required value pairs.
 */
const pairValues = function pairValues(left: Readonly<PairwiseFactor>, right: Readonly<PairwiseFactor>): Pair[] {
  return left.values.flatMap((leftValue: unknown): Pair[] => right.values.map((rightValue: unknown): Pair => ({ left: left.name, leftValue, right: right.name, rightValue })));
};

/**
 * Builds every required value pair across distinct factors.
 *
 * @param factors - Factors to combine.
 * @returns Required pairs.
 */
const pairsOf = function pairsOf(factors: readonly PairwiseFactor[]): Pair[] {
  return factors.flatMap((left: PairwiseFactor, index: number): Pair[] => factors.slice(index + magic1).flatMap((right: PairwiseFactor): Pair[] => pairValues(left, right)));
};

const PAIR = <const>{
  build(seed: Pair, factors: readonly PairwiseFactor[], pairs: readonly Pair[], pending: DeepReadonly<ReadonlySet<number>>): Record<string, unknown> {
    const row: Record<string, unknown> = { [seed.left]: seed.leftValue, [seed.right]: seed.rightValue };
    for (const factor of factors) {
      if (row[factor.name] !== NO_VALUE) {continue;}
      row[factor.name] = PAIR.choose(row, factor, pairs, pending);
    }
    return row;
  },

  choose(row: Readonly<Record<string, unknown>>, factor: PairwiseFactor, pairs: readonly Pair[], pending: DeepReadonly<ReadonlySet<number>>): unknown {
    let best: unknown = factor.values[magic0];
    let bestScore: number = -1;
    for (const value of factor.values) {
      const score: number = PAIR.gain(row, factor, value, pairs, pending);
      if (score > bestScore) {
        bestScore = score;
        best = value;
      }
    }
    return best;
  },

  covers(row: Readonly<Record<string, unknown>>, pair: Pair): boolean {
    return keyOf(row[pair.left]) === keyOf(pair.leftValue) && keyOf(row[pair.right]) === keyOf(pair.rightValue);
  },

  gain(row: Readonly<Record<string, unknown>>, factor: PairwiseFactor, value: unknown, pairs: readonly Pair[], pending: DeepReadonly<ReadonlySet<number>>): number {
    const candidate: Record<string, unknown> = { ...row, [factor.name]: value };
    let score: number = 0;
    for (const index of pending) {
      const pair: Pair | undefined = pairs[index];
      if (pair !== NO_VALUE && PAIR.covers(candidate, pair)) {score += magic1;}
    }
    return score;
  },

  remove(row: Readonly<Record<string, unknown>>, pairs: readonly Pair[], pending: DeepReadonly<Set<number>>): void {
    for (const index of [...pending]) {
      const pair: Pair | undefined = pairs[index];
      if (pair !== NO_VALUE && PAIR.covers(row, pair)) {pending.delete(index);}
    }
  },
};

/**
 * Selects the first pending pair as the next row seed.
 *
 * @param pairs - All required pairs.
 * @param pending - Pending pair indices.
 * @returns The seed pair.
 */
const seedPair = function seedPair(pairs: readonly Pair[], pending: DeepReadonly<ReadonlySet<number>>): Pair {
  const first: number | undefined = pending.values().next().value;
  const pair: Pair | undefined = first === NO_VALUE ? NO_VALUE : pairs[first];
  if (pair === NO_VALUE) {throw new Error("pairwise covering array has no pending pair");}
  return pair;
};

/**
 * Generates a deterministic pairwise covering array.
 *
 * @param factors - Factors and their value domains.
 * @returns Rows covering every value pair across distinct factors.
 */
export const pairwiseRows = function pairwiseRows(factors: readonly PairwiseFactor[]): PairwiseRow[] {
  const pairs: readonly Pair[] = pairsOf(factors);
  const pending: Set<number> = new Set(pairs.keys());
  const rows: PairwiseRow[] = [];
  while (pending.size > magic0) {
    const seed: Pair = seedPair(pairs, pending);
    const row: Record<string, unknown> = PAIR.build(seed, factors, pairs, pending);
    PAIR.remove(row, pairs, pending);
    rows.push(row);
  }
  return rows;
};
