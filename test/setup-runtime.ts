import { aroundEach } from "vitest";
import { randomBytes as nodeRandomBytes } from "node:crypto";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import { getRuntime, withRuntime, type Runtime } from "../src/core/runtime.js";

/**
 * Per-test runtime with its temporary roots.
 */
export interface TestRuntime extends Runtime {
  roots: string[];
  cleanups: (() => void | Promise<void>)[];
}

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  const runtime: TestRuntime = {
    fs,
    env: { ...process.env },
    fetch: (...args: Parameters<typeof globalThis.fetch>): ReturnType<typeof globalThis.fetch> => globalThis.fetch(...args),
    now: (): number => Date.now(),
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    clearTimeout: (handle: NodeJS.Timeout | undefined): void => {
      globalThis.clearTimeout(handle);
    },
    randomBytes: (size: number): Buffer => nodeRandomBytes(size),
    tmpdir: (): string => os.tmpdir(),
    homedir: (): string => os.homedir(),
    umask: (): number => 0o022,
    roots: [],
    cleanups: [],
  };
  try {
    await withRuntime(runtime, runTest);
  } finally {
    for (const cleanup of runtime.cleanups.reverse()) await cleanup();
    await Promise.all(runtime.roots.map((root: string) : Promise<void> => fs.rm(root, { recursive: true, force: true })));
  }
});

/**
 * Returns the current test runtime environment.
 *
 * @returns
 */
export function runtimeEnv(): NodeJS.ProcessEnv {
  return getRuntime().env;
}

/**
 * Returns the current test runtime's temporary roots.
 *
 * @returns
 */
export function runtimeRoots(): string[] {
  return (getRuntime() as TestRuntime).roots;
}

/**
 * Returns the current test runtime's cleanup callbacks.
 *
 * @returns
 */
export function runtimeCleanups(): (() => void | Promise<void>)[] {
  return (getRuntime() as TestRuntime).cleanups;
}
