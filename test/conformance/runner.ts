import type { ConformanceCase, ConformanceManifest } from './types.js';
import { type ConformanceSession, createSession } from './harness.js';
import {
  describe,
  it,
} from 'vitest';
import { annotated } from './runner-outcome.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { runOne } from './runner-checks.js';

type Manifest = DeepReadonly<ConformanceManifest>;
type Case = DeepReadonly<ConformanceCase>;
interface Matrix {
  readonly cases: readonly ConformanceCase[];
  readonly name: string;
}
type Session = DeepReadonly<ConformanceSession>;

type MatrixRequest = Readonly<{
  manifest: Manifest;
  matrix: Readonly<Matrix>;
  session: Session;
}>;

/** Runs each case of one conformance matrix in order. */
const runMatrix = async function runMatrix(
  {
    manifest,
    matrix,
    session,
  }: DeepReadonly<MatrixRequest>,
): Promise<void> {
  await eachSequential(matrix.cases, async (item: Case): Promise<void> => {
    const label: string = `${manifest.tool} / ${matrix.name} / ${item.name}`;
    await annotated(label, async () => await runOne(item, session));
  });
};

type SessionRequest = Readonly<{
  action: (session: Session) => Promise<void>;
  label: string;
  manifest: Manifest;
}>;

/** Creates a session, runs the requested body, and always cleans up. */
const withSession = async ({
  action,
  label,
  manifest,
}: Readonly<SessionRequest>): Promise<void> => {
  const started: ConformanceSession = await createSession(manifest);
  try {
    await annotated(label, async () => await action(started));
  } finally {
    await started.cleanup();
  }
};

/** Registers all explicit cases and matrices of one manifest. */
export const defineConformance = function defineConformance(manifest: Manifest): void {
  describe(`plugin conformance: ${manifest.tool}`, (): void => {
    for (const item of manifest.cases) {
      it(item.name, async (): Promise<void> => await withSession({
        action: async (session: Session): Promise<void> => await runOne(item, session),
        label: item.name,
        manifest,
      }));
    }
    for (const matrix of manifest.matrices ?? []) {
      it(matrix.name, async (): Promise<void> => await withSession({
        action: async (session: Session): Promise<void> => await annotated(matrix.name, async () => await runMatrix({
          manifest,
          matrix,
          session,
        })),
        label: matrix.name,
        manifest,
      }));
    }
  });
};
