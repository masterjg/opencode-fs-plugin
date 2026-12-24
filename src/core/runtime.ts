import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import { OCTAL_022 } from './numbers-base.js';
import { ONE } from './numbers.js';
import type { Ro } from './readonly.js';

export interface Runtime {
  readonly clearTimeout: (handle: Ro<NodeJS.Timeout | undefined>) => void;
  readonly env: NodeJS.ProcessEnv;
  readonly fetch: typeof globalThis.fetch;
  readonly fs: typeof fsPromises;
  readonly homedir: () => string;
  readonly now: () => number;
  readonly randomBytes: (size: number) => Buffer;
  readonly setTimeout: (callback: () => void, ms?: number) => NodeJS.Timeout;
  readonly tmpdir: () => string;
  readonly umask: () => number;
}
const captureUmask = function captureUmask(): number {
  const current: number = process.umask(OCTAL_022);
  process.umask(current);
  return current;
};
const PROCESS_UMASK: number = captureUmask();
const defaultRuntime: Runtime = {
  clearTimeout: (handle: Ro<NodeJS.Timeout | undefined>): void => {
    globalThis.clearTimeout(handle);
  },
  env: process.env,
  fetch: globalThis.fetch.bind(globalThis),
  fs: fsPromises,
  homedir: (): string => os.homedir(),
  now: (): number => Date.now(),
  randomBytes: (size: number): Buffer => nodeRandomBytes(size),
  setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
  tmpdir: (): string => os.tmpdir(),
  umask: (): number => PROCESS_UMASK,
};
const storage: AsyncLocalStorage<Runtime> = new AsyncLocalStorage<Runtime>();
export const getRuntime = function getRuntime(): Runtime {
  return storage.getStore() ?? defaultRuntime;
};
export const withRuntime = function withRuntime<T>(runtime: Ro<Runtime>, fn: () => T): T {
  return storage.run(runtime, fn);
};
export const fs: typeof fsPromises = new Proxy<typeof fsPromises>(fsPromises, {
  get: (...args: Ro<[
    unknown,
string | symbol,
unknown,
  ]>): unknown => Reflect.get(getRuntime().fs, args[ONE]),
});
