import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes as nodeRandomBytes } from "node:crypto";
import * as fsPromises from "node:fs/promises";
import * as os from "node:os";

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
  readonly randomBytes: (size: number) => Buffer;
  readonly tmpdir: () => string;
  readonly homedir: () => string;
  readonly umask: () => number;
}

/**
 * Captures the process umask once. Node has no non-deprecated getter; only the
 * setter overload reports the previous mask, so set a placeholder and restore
 * it in the same synchronous turn.
 *
 * @returns The captured process umask.
 */
function captureUmask(): number {
  const current: number = process.umask(0o022);
  process.umask(current);
  return current;
}

const PROCESS_UMASK: number = captureUmask();

const defaultRuntime: Runtime = {
  fs: fsPromises,
  env: process.env,
  fetch: (...args: Parameters<typeof globalThis.fetch>): ReturnType<typeof globalThis.fetch> => globalThis.fetch(...args),
  now: (): number => Date.now(),
  setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle: NodeJS.Timeout | undefined): void => {
    globalThis.clearTimeout(handle);
  },
  randomBytes: (size: number): Buffer => nodeRandomBytes(size),
  tmpdir: (): string => os.tmpdir(),
  homedir: (): string => os.homedir(),
  umask: (): number => PROCESS_UMASK,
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
