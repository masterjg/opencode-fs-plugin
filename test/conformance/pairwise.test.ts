import {
  arrayOf,
  isRecord,
  recordOf,
} from '../values.js';
import type { ConformanceCase, ConformanceManifest } from './types.js';
import {
  describe,
  it,
} from 'vitest';
import {
  magic0,
  magic120000,
  magic2,
} from '../magic-numbers.js';
import {
  type PairwiseFactor,
  type PairwiseRow,
  pairwiseRows,
} from './pairwise.js';
import { assertPairCoverage } from './pairwise-assert.js';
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

/** Checks whether a case is an unblocked valid base candidate. */
const isBaseCandidate = function isBaseCandidate(item: DeepReadonly<ConformanceCase>): boolean {
  const noExpectation: boolean = item.expect?.code === NO_VALUE;
  const noPipe: boolean = item.pipeInput === NO_VALUE;
  return noExpectation && noPipe && !(item.deny ?? false);
};

/** Picks the case with the largest input surface as the pairwise base. */
const baseCase = function baseCase(manifest: DeepReadonly<ConformanceManifest>): ConformanceCase {
  const candidates: readonly ConformanceCase[] = manifest.cases.filter(isBaseCandidate);
  return candidates.reduce(
    (best: DeepReadonly<ConformanceCase>, item: DeepReadonly<ConformanceCase>): ConformanceCase => {
      if (Object.keys(item.input).length > Object.keys(best.input).length) {
        return item;
      }
      return best;
    },
  );
};

/** Reads literal values from a schema object. */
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

/** Derives one finite factor from a schema field. */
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

/** Derives boolean and enum factors from one live schema. */
const factorsOf = function factorsOf(schema: DeepReadonly<TSchema>): PairwiseFactor[] {
  const record: Record<string, unknown> = recordOf(schema, 'tool schema');
  const rawProperties: unknown = record.properties;
  const properties: Readonly<Record<string, unknown>> = isRecord(rawProperties) ? rawProperties : {};
  return Object.entries(properties)
    .map(([name, field]: readonly [string, unknown]): PairwiseFactor | undefined => factorOf(name, field))
    .filter((factor: PairwiseFactor | undefined): factor is PairwiseFactor => factor !== NO_VALUE);
};

const sessionFactors = async function sessionFactors(
  manifest: DeepReadonly<ConformanceManifest>,
): Promise<PairwiseFactor[]> {
  const probe = await createSession(manifest);
  try {
    const tool: RegisteredSchema | undefined = probe.editor.tools.find(
      (entry: RegisteredSchema): boolean => entry.name === manifest.tool,
    );
    if (tool === NO_VALUE) {
      throw new Error(`missing registered tool: ${manifest.tool}`);
    }
    return factorsOf(tool.input);
  } finally {
    await probe.cleanup();
  }
};

const runPairwiseRow = async function runPairwiseRow(
  manifest: DeepReadonly<ConformanceManifest>,
  base: Readonly<Record<string, unknown>>,
  row: PairwiseRow,
): Promise<void> {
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
};

const pairwiseCase = async function pairwiseCase(manifest: DeepReadonly<ConformanceManifest>): Promise<void> {
  const factors: PairwiseFactor[] = await sessionFactors(manifest);
  if (factors.length < magic2) {
    return;
  }
  const rows: PairwiseRow[] = pairwiseRows(factors);
  assertPairCoverage(factors, rows);
  const base: Readonly<Record<string, unknown>> = baseCase(manifest).input;
  await eachSequential(rows, async (row): Promise<void> => {
    await runPairwiseRow(
      manifest,
      base,
      row,
    );
  });
};

describe('pairwise value matrices', (): void => {
  for (const manifest of MANIFESTS) {
    if (SKIP.has(manifest.tool)) {
      continue;
    }
    it(
      `${manifest.tool} covers every value pair`,
      async (): Promise<void> => await pairwiseCase(manifest),
      magic120000,
    );
  }
});
