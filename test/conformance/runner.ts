import type {
  ConformanceCase,
  ConformanceManifest,
} from './types.js';
import { type ConformanceSession, createSession } from './harness.js';
import {
  describe,
  it,
} from 'vitest';
import { annotated } from './runner-outcome.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { runOne } from './runner-checks.js';

interface MatrixRequest {
  readonly manifest: ConformanceManifest;
  readonly matrix: Readonly<{ cases: readonly ConformanceCase[]; name: string }>;
  readonly session: ConformanceSession;
}

/** Runs each case of one conformance matrix in order. */
const runMatrix = async function runMatrix(request: DeepReadonly<MatrixRequest>): Promise<void> {
  await eachSequential(request.matrix.cases, async (item: DeepReadonly<ConformanceCase>): Promise<void> => {
    await annotated(
      `${request.manifest.tool} / ${request.matrix.name} / ${item.name}`,
      async () => await runOne(item, request.session),
    );
  });
};

type SessionRequest = {
  readonly action: (session: DeepReadonly<ConformanceSession>) => Promise<void>;
  readonly label: string;
} & Readonly<{ manifest: ConformanceManifest }>;

/** Creates a session, runs the requested body, and always cleans up. */
const withSession = async ({
  action,
  label,
  manifest,
}: DeepReadonly<SessionRequest>): Promise<void> => {
  const started: ConformanceSession = await createSession(manifest);
  try {
    await annotated(label, async () => await action(started));
  } finally {
    await started.cleanup();
  }
};

const caseBody = function caseBody(
  item: DeepReadonly<ConformanceCase>,
  manifest: DeepReadonly<ConformanceManifest>,
): () => Promise<void> {
  return async (): Promise<void> => await withSession({
    action: async (session: DeepReadonly<ConformanceSession>): Promise<void> => await runOne(item, session),
    label: item.name,
    manifest,
  });
};

const matrixBody = function matrixBody(
  manifest: DeepReadonly<ConformanceManifest>,
  matrix: DeepReadonly<{ cases: readonly ConformanceCase[]; name: string }>,
): () => Promise<void> {
  return async (): Promise<void> => await withSession({
    action: async (session: DeepReadonly<ConformanceSession>): Promise<void> => await annotated(
      matrix.name,
      async () => await runMatrix({
        manifest,
        matrix,
        session,
      }),
    ),
    label: matrix.name,
    manifest,
  });
};

/**
 * Registers all explicit cases and matrices of one manifest.
 *
 * @param manifest - Tool manifest.
 */
export const defineConformance = function defineConformance(
  manifest: DeepReadonly<ConformanceManifest>,
): void {
  describe(`plugin conformance: ${manifest.tool}`, (): void => {
    for (const item of manifest.cases) {
      it(item.name, caseBody(item, manifest));
    }
    for (const matrix of manifest.matrices ?? []) {
      it(matrix.name, matrixBody(manifest, matrix));
    }
  });
};
