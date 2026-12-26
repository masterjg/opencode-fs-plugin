import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { FaultRuntime } from './fault-proxy.js';
import { OCTAL_022 } from '../../src/core/numbers-base.js';
import { withRuntime } from '../../src/core/runtime.js';

type TestBody = () => Promise<void>;

/** Builds a mutable fault runtime with the supplied fetch implementation. */
export const baseFaultRuntime = function baseFaultRuntime(fetchImpl: FaultRuntime['fetch']): FaultRuntime {
  return {
    clearTimeout: (handle: DeepReadonly<NodeJS.Timeout | undefined>): void => globalThis.clearTimeout(handle),
    env: { ...process.env },
    faults: [],
    fetch: fetchImpl,
    fetchResponses: [],
    fs,
    homedir: (): string => os.homedir(),
    now: (): number => Date.now(),
    randomBytes: (size: number): Buffer => Buffer.alloc(size),
    roots: [],
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    tmpdir: (): string => os.tmpdir(),
    umask: (): number => OCTAL_022,
  };
};

/** Removes tracked temporary roots concurrently. */
export const removeFaultRoots = async function removeFaultRoots(roots: readonly string[]): Promise<void> {
  const pending: Promise<void>[] = [];
  roots.forEach((root: string): void => {
    pending.push(fs.rm(root, { force: true, recursive: true }));
  });
  await Promise.all(pending);
};

interface FaultRuntimeRequest {
  readonly runTest: TestBody;
  readonly runtime: DeepReadonly<FaultRuntime>;
}

/** Installs one fault runtime for a test body and cleans roots afterwards. */
export const withFaultRuntime = async function withFaultRuntime(request: FaultRuntimeRequest): Promise<void> {
  const { runTest, runtime } = request;
  const cleanup = async (): Promise<void> => await removeFaultRoots(runtime.roots);
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await cleanup();
  }
};

/** Shared no-op value for runtime fetch defaults. */
export const unavailableFetch = async function unavailableFetch(): Promise<Response> {
  await Promise.resolve();
  throw new Error('unexpected fetch');
};
