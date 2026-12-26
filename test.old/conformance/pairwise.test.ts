import {
  arrayOf,
  isRecord,
  recordOf,
} from '../values.js';
import type { ConformanceCase, ConformanceManifest } from './types.js';
import { describe, it } from 'vitest';
import {
  NUMBER_120000,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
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

const SKIP_TOOLS: readonly string[] = [
  'cat',
  'cp',
  'command',
  'kill',
];
const SKIP: ReadonlySet<string> = new Set(SKIP_TOOLS);

type Session = Awaited<ReturnType<typeof createSession>>;
type Manifest = DeepReadonly<ConformanceManifest>;

/** Runs an action against a fresh session. */
const withProbe = async <T>(manifest: Manifest, action: (session: Session) => Promise<T> | T): Promise<T> => {
  const probe: Session = await createSession(manifest);
  try {
    const value: T = await action(probe);
    return value;
  } finally {
    await probe.cleanup();
  }
};

/** Checks whether a case is an unblocked valid base candidate. */
const isBaseCandidate = function isBaseCandidate(item: DeepReadonly<ConformanceCase>): boolean {
  return item.expect?.code === NO_VALUE && item.pipeInput === NO_VALUE && !(item.deny ?? false);
};

/** Picks the case with the largest input surface as the pairwise base. */
const baseCase = function baseCase(manifest: Manifest): ConformanceCase {
  return manifest.cases.filter(isBaseCandidate).reduce(
    (best: DeepReadonly<ConformanceCase>, item: DeepReadonly<ConformanceCase>): ConformanceCase => {
      const larger: boolean = Object.keys(item.input).length > Object.keys(best.input).length;
      return larger ? item : best;
    },
  );
};

/** Reads literal values from a schema object. */
const literalsOf = (field: Readonly<Record<string, unknown>>): readonly unknown[] => {
  if (Array.isArray(field.anyOf)) {
    return arrayOf(field.anyOf, 'anyOf').flatMap((part: unknown): unknown[] => {
      if (!isRecord(part)) {
        return [];
      }
      return part.const === NO_VALUE ? [] : [part.const];
    });
  }
  return Array.isArray(field.enum) ? arrayOf(field.enum, 'enum') : [];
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
  return literals.length === ZERO ? NO_VALUE : { name, values: literals };
};

/** Derives boolean and enum factors from one live schema. */
const factorsOf = function factorsOf(schema: DeepReadonly<TSchema>): PairwiseFactor[] {
  const rawProperties: unknown = recordOf(schema, 'tool schema').properties;
  const properties: Readonly<Record<string, unknown>> = isRecord(rawProperties) ? rawProperties : {};
  return Object.entries(properties)
    .map(([name, field]: readonly [string, unknown]): PairwiseFactor | undefined => factorOf(name, field))
    .filter((factor: PairwiseFactor | undefined): factor is PairwiseFactor => factor !== NO_VALUE);
};

const sessionFactors = async function sessionFactors(manifest: Manifest): Promise<PairwiseFactor[]> {
  return await withProbe(manifest, async (session): Promise<PairwiseFactor[]> => {
    const tool: RegisteredSchema | undefined = session.editor.tools.find(
      (entry: RegisteredSchema): boolean => entry.name === manifest.tool,
    );
    if (tool === NO_VALUE) {
      throw new Error(`missing registered tool: ${manifest.tool}`);
    }
    return await Promise.resolve(factorsOf(tool.input));
  });
};

type PairwiseRun = readonly [
  manifest: Manifest,
  base: Readonly<Record<string, unknown>>,
  row: PairwiseRow,
];

const rejectionMessage = function rejectionMessage(
  manifest: Manifest,
  row: PairwiseRow,
  error: unknown,
): string {
  return `${manifest.tool} rejected ${JSON.stringify(row)}: ${errorText(error)}`;
};

const runPairwiseRow = async ([
  manifest,
  base,
  row,
]: PairwiseRun): Promise<void> => {
  await withProbe(manifest, async (session): Promise<void> => {
    const input: Record<string, unknown> = { ...base, ...row };
    const name: string = `${manifest.tool} pairwise`;
    const result = await session.run({ input, name });
    if (result.outcome.rejected) {
      throw new Error(rejectionMessage(
        manifest,
        row,
        result.outcome.failure.error,
      ));
    }
  });
};

type PairwiseCase = (manifest: Manifest) => Promise<void>;

const pairwiseCase: PairwiseCase = async (manifest): Promise<void> => {
  const [factors]: readonly [PairwiseFactor[]] = [await sessionFactors(manifest)];
  if (factors.length < TWO) {
    return;
  }
  const rows: PairwiseRow[] = pairwiseRows(factors);
  assertPairCoverage(factors, rows);
  const base: Readonly<Record<string, unknown>> = baseCase(manifest).input;
  const runner = async (row: PairwiseRow): Promise<void> => await runPairwiseRow([
    manifest,
    base,
    row,
  ]);
  await eachSequential(rows, runner);
};

const MANIFEST_ROWS: readonly (readonly [string, () => Promise<void>])[] = MANIFESTS
  .filter((manifest: Manifest): boolean => !SKIP.has(manifest.tool))
  .map((manifest: Manifest): readonly [string, () => Promise<void>] => [
    `${manifest.tool} covers every value pair`,
    async (): Promise<void> => await pairwiseCase(manifest),
  ]);

describe('pairwise value matrices', (): void => {
  MANIFEST_ROWS.forEach((entry): void => {
    const [name, body] = entry;
    it(
      name,
      body,
      NUMBER_120000,
    );
  });
});
