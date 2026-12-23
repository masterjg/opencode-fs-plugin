import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

/** One named sandbox body, registered as a test in insertion order. */
export type SandboxCase = () => Promise<void>;

/** Requires a pending sandbox operation to reject with a stable error code. */
export const requireCode = async function requireCode(
  operation: DeepReadonly<Promise<unknown>>,
  code: string,
): Promise<void> {
  const [settled] = await Promise.allSettled([operation]);
  expect(settled).toMatchObject({ reason: { code }, status: 'rejected' });
};
