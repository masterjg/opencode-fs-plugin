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
function keyOf(value: unknown): string {
  return value === undefined ? "undefined" : JSON.stringify(value);
}

/**
 * Builds every required value pair.
 *
 * @param factors - Factors to combine.
 * @returns Required pairs.
 */
function pairsOf(factors: readonly PairwiseFactor[]): Pair[] {
  const pairs: Pair[] = [];
  for (const [index, left] of factors.entries()) {
    for (const right of factors.slice(index + 1)) {
      for (const leftValue of left.values) {
        for (const rightValue of right.values) pairs.push({ left: left.name, leftValue, right: right.name, rightValue });
      }
    }
  }
  return pairs;
}

const PAIR = {
  covers(row: Readonly<Record<string, unknown>>, pair: Pair): boolean {
    return keyOf(row[pair.left]) === keyOf(pair.leftValue) && keyOf(row[pair.right]) === keyOf(pair.rightValue);
  },

  gain(row: Readonly<Record<string, unknown>>, factor: PairwiseFactor, value: unknown, pairs: readonly Pair[], pending: ReadonlySet<number>): number {
    const candidate: Record<string, unknown> = { ...row, [factor.name]: value };
    let score: number = 0;
    for (const index of pending) if (PAIR.covers(candidate, pairs[index] as Pair)) score += 1;
    return score;
  },

  choose(row: Readonly<Record<string, unknown>>, factor: PairwiseFactor, pairs: readonly Pair[], pending: ReadonlySet<number>): unknown {
    let best: unknown = factor.values[0];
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

  build(seed: Pair, factors: readonly PairwiseFactor[], pairs: readonly Pair[], pending: ReadonlySet<number>): Record<string, unknown> {
    const row: Record<string, unknown> = { [seed.left]: seed.leftValue, [seed.right]: seed.rightValue };
    for (const factor of factors) {
      if (row[factor.name] !== undefined) continue;
      row[factor.name] = PAIR.choose(row, factor, pairs, pending);
    }
    return row;
  },

  remove(row: Readonly<Record<string, unknown>>, pairs: readonly Pair[], pending: Set<number>): void {
    for (const index of [...pending]) if (PAIR.covers(row, pairs[index] as Pair)) pending.delete(index);
  },
} as const;

/**
 * Generates a deterministic pairwise covering array.
 *
 * @param factors - Factors and their value domains.
 * @returns Rows covering every value pair across distinct factors.
 */
export function pairwiseRows(factors: readonly PairwiseFactor[]): PairwiseRow[] {
  const pairs: readonly Pair[] = pairsOf(factors);
  const pending = new Set<number>(pairs.map((_pair, index: number) : number => index));
  const rows: PairwiseRow[] = [];
  while (pending.size > 0) {
    const seed: Pair = pairs[pending.values().next().value as number] as Pair;
    const row: Record<string, unknown> = PAIR.build(seed, factors, pairs, pending);
    PAIR.remove(row, pairs, pending);
    rows.push(row);
  }
  return rows;
}
