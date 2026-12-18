import * as fs from "node:fs/promises";
import * as os from "node:os";
import { getRuntime, type Runtime, withRuntime } from "../src/core/runtime.js";
import { aroundEach } from "vitest";
import type { DeepReadonly } from "../src/core/readonly.js";
import { eachSequential } from "../src/core/sequential.js";
import { magic0o022 } from "./magic-numbers.js";
import { randomBytes as nodeRandomBytes } from "node:crypto";

/**
 * Per-test runtime with its temporary roots.
 */
export interface TestRuntime extends Runtime {
  cleanups: (() => void | Promise<void>)[];
  roots: string[];
}

/**
 * Checks whether a runtime is the per-test runtime.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime has test cleanup state.
 */
const isTestRuntime = function isTestRuntime(value: unknown): value is TestRuntime {
  return typeof value === "object" && value !== null && "cleanups" in value && "roots" in value;
};

/**
 * Returns the active per-test runtime.
 *
 * @returns The per-test runtime.
 */
const testRuntime = function testRuntime(): TestRuntime {
  const runtime: Runtime = getRuntime();
  if (!isTestRuntime(runtime)) {throw new Error("test runtime state is unavailable");}
  return runtime;
};

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  const runtime: TestRuntime = {
    cleanups: [],
    clearTimeout: (handle: DeepReadonly<NodeJS.Timeout | undefined>): void => globalThis.clearTimeout(handle),
    env: { ...process.env },
    fetch: globalThis.fetch,
    fs,
    homedir: os.homedir,
    now: Date.now,
    randomBytes: nodeRandomBytes,
    roots: [],
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    tmpdir: os.tmpdir,
    umask: (): number => magic0o022,
  };
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await eachSequential(runtime.cleanups.reverse(), async (cleanup): Promise<void> => {await cleanup();});
    await Promise.all(runtime.roots.map(async (root: string) : Promise<void> => await fs.rm(root, { force: true, recursive: true })));
  }
});

/**
 * Returns the current test runtime environment.
 *
 * @returns The current environment map.
 */
export const runtimeEnv = function runtimeEnv(): NodeJS.ProcessEnv {
  return getRuntime().env;
};

/**
 * Returns the current test runtime's temporary roots.
 *
 * @returns The mutable temporary root list.
 */
export const runtimeRoots = function runtimeRoots(): string[] {
  return testRuntime().roots;
};

/**
 * Returns the current test runtime's cleanup callbacks.
 *
 * @returns The mutable cleanup callback list.
 */
export const runtimeCleanups = function runtimeCleanups(): (() => void | Promise<void>)[] {
  return testRuntime().cleanups;
};
