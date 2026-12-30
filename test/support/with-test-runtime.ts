import type { Ro } from '@/core/readonly/ro.js';
import { TestRuntime } from '@support/test-runtime.js';

/**
 * Runs a callback with a fresh isolated test runtime and disposes it afterward.
 *
 * @param run The run input.
 * @param env The env input.
 */
export const withTestRuntime = async function withTestRuntime(
  run: (testRuntime: Ro<TestRuntime>) => void | Promise<void>,
  env: Readonly<Record<string, string | undefined>> = {},
): Promise<void> {
  const runtime = new TestRuntime(env);
  try {
    await run(runtime);
  } finally {
    await runtime.dispose();
  }
};
