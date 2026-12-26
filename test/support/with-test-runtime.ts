import type { Ro } from '@/core/support/readonly/ro.js';
import { TestRuntime } from '@support/test-runtime.js';

/** Runs a callback with a fresh isolated test runtime and disposes it afterward. */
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
