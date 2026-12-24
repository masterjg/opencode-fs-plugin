import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';

/** One named sandbox body, registered as a test in insertion order. */
export type SandboxCase = () => Promise<void>;

/** Requires a pending sandbox operation to reject with a stable error code. */
export const requireCode = async (
  operation: DeepReadonly<Promise<unknown>>,
  code: string,
): Promise<void> => {
  const captured: unknown = await operation.then(
    (): never => {
      throw new Error('expected the operation to reject');
    },
    (error: unknown): unknown => error,
  );
  expect(captured).toMatchObject({ code });
};

/** Runs each probe factory and checks its rejection code. */
export const checkProbes = async (
  probes: readonly (readonly [() => Promise<unknown>, string])[],
): Promise<void> => {
  await eachSequential(probes, async ([probe, code]): Promise<void> => {
    await requireCode(probe(), code);
  });
};
