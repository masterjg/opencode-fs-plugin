import {
  arrayOf,
  isRecord,
  recordOf,
} from '../values.js';
import type { ConformanceCase, ConformanceManifest } from './types.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic120000,
  magic2,
} from '../magic-numbers.js';
import {
  type PairwiseFactor,
  type PairwiseRow,
  pairwiseRows,
} from './pairwise.js';
import { createSession } from './harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorText } from './harness-values.js';
import { MANIFESTS } from './manifests/index.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { TSchema } from '@sinclair/typebox';

/** A registered tool slice used by the pairwise pass. */
interface RegisteredSchema {
  readonly input: DeepReadonly<TSchema>;
  readonly name: string;
}

const SKIP: ReadonlySet<string> = new Set([
  'cat',
  'cp',
  'command',
  'kill',
]);

/**
 * Picks the case with the largest input surface as the pairwise base.
 *
 * @param manifest - Tool manifest.
 * @returns The base case.
 */
const baseCase = (manifest: DeepReadonly<ConformanceManifest>): ConformanceCase => {
  const candidates: readonly ConformanceCase[] = manifest.cases.filter(
    (item: DeepReadonly<ConformanceCase>): boolean =>
      item.expect?.code === NO_VALUE && item.pipeInput === NO_VALUE && !(item.deny ?? false),
  );
  return candidates.reduce(
    (best: DeepReadonly<ConformanceCase>, item: DeepReadonly<ConformanceCase>): ConformanceCase => {
      if (Object.keys(item.input).length > Object.keys(best.input).length) {
        return item;
      }
      return best;
    },
  );
};

/**
 * Reads literal values from a schema object.
 *
 * @param field - Schema record.
 * @returns Literal values from anyOf or enum.
 */
const literalsOf = (field: Readonly<Record<string, unknown>>): readonly unknown[] => {
  const anyOf: unknown = field.anyOf;
  if (Array.isArray(anyOf)) {
    return arrayOf(anyOf, 'anyOf').flatMap((part: unknown): unknown[] => {
      if (isRecord(part) && part.const !== NO_VALUE) {
        return [part.const];
      }
      return [];
    });
  }
  const enumValue: unknown = field.enum;
  return Array.isArray(enumValue) ? arrayOf(enumValue, 'enum') : [];
};

/**
 * Derives one finite factor from a schema field.
 *
 * @param name - Field name.
 * @param field - Raw field schema.
 * @returns The factor, or undefined when the domain is not finite.
 */
const factorOf = (name: string, field: unknown): PairwiseFactor | undefined => {
  if (!isRecord(field)) {
    return NO_VALUE;
  }
  if (field.type === 'boolean') {
    return { name, values: [false, true] };
  }
  const literals: readonly unknown[] = literalsOf(field);
  return literals.length === magic0 ? NO_VALUE : { name, values: literals };
};

/**
 * Derives boolean and enum factors from one live schema.
 *
 * @param schema - Registered tool schema.
 * @returns Factors with finite domains.
 */
const factorsOf = function factorsOf(schema: DeepReadonly<TSchema>): PairwiseFactor[] {
  const record: Record<string, unknown> = recordOf(schema, 'tool schema');
  const rawProperties: unknown = record.properties;
  const properties: Readonly<Record<string, unknown>> = isRecord(rawProperties) ? rawProperties : {};
  return Object.entries(properties)
    .map(([name, field]: readonly [string, unknown]): PairwiseFactor | undefined => factorOf(name, field))
    .filter((factor: PairwiseFactor | undefined): factor is PairwiseFactor => factor !== NO_VALUE);
};

/**
 * Asserts every value pair for two factors appears in at least one row.
 *
 * @param left - Left factor.
 * @param right - Right factor.
 * @param rows - Generated rows.
 */
const assertFactorPairs = function assertFactorPairs(
  left: Readonly<PairwiseFactor>,
  right: Readonly<PairwiseFactor>,
  rows: readonly PairwiseRow[],
): void {
  for (const leftValue of left.values) {
    for (const rightValue of right.values) {
      const covered: boolean = rows.some(
        (row: PairwiseRow): boolean =>
          JSON.stringify(row[left.name]) === JSON.stringify(leftValue)
          && JSON.stringify(row[right.name]) === JSON.stringify(rightValue),
      );
      expect(covered, `${left.name}=${JSON.stringify(leftValue)} x ${right.name}=${JSON.stringify(rightValue)}`).toBe(
        true,
      );
    }
  }
};

/**
 * Verifies that every value pair appears in at least one generated row.
 *
 * @param factors - Factors.
 * @param rows - Generated rows.
 */
const assertPairCoverage = (factors: readonly PairwiseFactor[], rows: readonly PairwiseRow[]): void => {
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

describe('pairwise value matrices', (): void => {
  for (const manifest of MANIFESTS) {
    if (SKIP.has(manifest.tool)) {
      continue;
    }
    it(
      `${manifest.tool} covers every value pair`,
      async (): Promise<void> => {
        const probe = await createSession(manifest);
        let factors: PairwiseFactor[];
        try {
          const tool: RegisteredSchema | undefined = probe.editor.tools.find(
            (entry: RegisteredSchema): boolean => entry.name === manifest.tool,
          );
          if (tool === NO_VALUE) {
            throw new Error(`missing registered tool: ${manifest.tool}`);
          }
          factors = factorsOf(tool.input);
        } finally {
          await probe.cleanup();
        }
        if (factors.length < magic2) {
          return;
        }
        const rows: PairwiseRow[] = pairwiseRows(factors);
        assertPairCoverage(factors, rows);
        const base: Readonly<Record<string, unknown>> = baseCase(manifest).input;
        await eachSequential(rows, async (row): Promise<void> => {
          const session = await createSession(manifest);
          try {
            const result = await session.run({ input: { ...base, ...row }, name: `${manifest.tool} pairwise` });
            if (result.outcome.rejected) {
              throw new Error(
                `${manifest.tool} rejected ${JSON.stringify(row)}: ${errorText(result.outcome.failure.error)}`,
              );
            }
          } finally {
            await session.cleanup();
          }
        });
      },
      magic120000,
    );
  }
});
