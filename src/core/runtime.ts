import { AsyncLocalStorage } from "node:async_hooks";
import * as fsPromises from "node:fs/promises";

/**
 * Replaceable process dependencies used by the plugin and its tests.
 */
export interface Runtime {
  readonly fs: typeof fsPromises;
  readonly env: NodeJS.ProcessEnv;
  readonly fetch: typeof globalThis.fetch;
  readonly now: () => number;
  readonly setTimeout: (callback: () => void, ms?: number) => NodeJS.Timeout;
  readonly clearTimeout: (handle: NodeJS.Timeout | undefined) => void;
}

const defaultRuntime: Runtime = {
  fs: fsPromises,
  env: process.env,
  fetch: (...args: Parameters<typeof globalThis.fetch>): ReturnType<typeof globalThis.fetch> => globalThis.fetch(...args),
  now: (): number => Date.now(),
  setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle: NodeJS.Timeout | undefined): void => {
    globalThis.clearTimeout(handle);
  },
};

const storage: AsyncLocalStorage<Runtime> = new AsyncLocalStorage<Runtime>();

/**
 * Returns the runtime bound to the current async context.
 *
 * @returns
 */
export function getRuntime(): Runtime {
  return storage.getStore() ?? defaultRuntime;
}

/**
 * Runs a function with a runtime bound to its async context.
 *
 * @param runtime -
 * @param fn -
 * @returns
 */
export function withRuntime<T>(runtime: Runtime, fn: () => T): T {
  return storage.run(runtime, fn);
}

/**
 * Filesystem facade that resolves the current runtime on every access.
 */
export const fs: typeof fsPromises = new Proxy(fsPromises, {
  get: (_target: typeof fsPromises, property: string | symbol): unknown => Reflect.get(getRuntime().fs, property),
});
