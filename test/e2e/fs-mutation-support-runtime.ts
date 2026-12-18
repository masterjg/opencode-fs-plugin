import type * as fs from "node:fs/promises";
import { getRuntime, type Runtime, withRuntime } from "../../src/core/runtime.js";
import { magic0, magic1 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { isRecord } from "../values.js";

/** Per-test instrumentation state for copy and rename calls. */
export interface CopyState {
  active: number;
  beforeRename: null | ((source: string, destination: string) => Promise<void> | void);
  calls: number;
  max: number;
  renameError: boolean;
  yield: boolean;
}

interface MutationRuntime extends Runtime {
  copyState: CopyState;
}

/**
 * Checks whether a value carries copy instrumentation state.
 *
 * @param value - Value to inspect.
 * @returns True when the value is copy instrumentation state.
 */
const isCopyState = function isCopyState(value: unknown): value is CopyState {
  return isRecord(value) && typeof value.active === "number" && typeof value.calls === "number";
};

/**
 * Checks whether a runtime carries the mutation copy state.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime is a mutation runtime.
 */
const isMutationRuntime = function isMutationRuntime(value: DeepReadonly<Runtime>): value is MutationRuntime {
  const record: unknown = value;
  return isRecord(record) && isCopyState(record.copyState);
};

/**
 * Returns the current test's copy instrumentation.
 *
 * @returns The shared copy state.
 */
export const mutationState = function mutationState(): CopyState {
  const runtime: Runtime = getRuntime();
  const inspected: DeepReadonly<Runtime> = runtime;
  if (!isMutationRuntime(inspected)) {throw new Error("mutation runtime state is unavailable");}
  return inspected.copyState;
};

/**
 * Resets the copy instrumentation for one measured run.
 *
 * @param yieldCopies - Whether copy calls should yield before completing.
 */
export const resetInstrumentation = function resetInstrumentation(yieldCopies: boolean): void {
  const state: CopyState = mutationState();
  state.active = magic0;
  state.max = magic0;
  state.calls = magic0;
  state.yield = yieldCopies;
};

/**
 * Yields once to the next macrotask.
 *
 * @returns Resolves on the next immediate callback.
 */
const yieldImmediate = async function yieldImmediate(): Promise<void> {
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
    setImmediate(resolve);
  });
};

/**
 * Wraps copyFile with the shared instrumentation.
 *
 * @param target - Filesystem implementation to delegate to.
 * @returns The instrumented copyFile function.
 */
const instrumentCopyFile = function instrumentCopyFile(target: DeepReadonly<typeof fs>): (...args: DeepReadonly<Parameters<typeof fs.copyFile>>) => Promise<void> {
  return async (...args: DeepReadonly<Parameters<typeof fs.copyFile>>): Promise<void> => {
    const state: CopyState = mutationState();
    state.active += magic1;
    state.max = Math.max(state.max, state.active);
    state.calls += magic1;
    if (state.yield) {await yieldImmediate();}
    try {
      await target.copyFile(...args);
    } finally {
      state.active -= magic1;
    }
  };
};

/**
 * Wraps rename with before-rename hooks and cross-device errors.
 *
 * @param target - Filesystem implementation to delegate to.
 * @returns The instrumented rename function.
 */
const instrumentRename = function instrumentRename(target: DeepReadonly<typeof fs>): (...args: DeepReadonly<Parameters<typeof fs.rename>>) => Promise<void> {
  return async (...args: DeepReadonly<Parameters<typeof fs.rename>>): Promise<void> => {
    const { beforeRename }: CopyState = mutationState();
    if (beforeRename !== null) {await beforeRename(String(args[magic0]), String(args[magic1]));}
    if (mutationState().renameError) {throw Object.assign(new Error("EXDEV"), { code: "EXDEV" });}
    await target.rename(...args);
  };
};

/**
 * Builds a deterministic random-bytes source for mktemp tests.
 *
 * @param size - Byte count.
 * @returns A zero-filled buffer.
 */
const zeroRandomBytes = function zeroRandomBytes(size: number): Buffer {
  return Buffer.alloc(size);
};

/**
 * Wraps a filesystem implementation with copy and rename instrumentation.
 *
 * @param base - Filesystem implementation to wrap.
 * @returns The proxied filesystem.
 */
const wrapFs = function wrapFs(base: DeepReadonly<typeof fs>): typeof fs {
  const wrapped: typeof fs = new Proxy(base, {
    get: (target: DeepReadonly<typeof fs>, property: string | symbol): unknown => {
      if (property === "copyFile") {return instrumentCopyFile(target);}
      if (property === "rename") {return instrumentRename(target);}
      return Reflect.get(target, property);
    },
  });
  return wrapped;
};

/**
 * Installs the mutation runtime for one test.
 *
 * @param runTest - Test callback to run under the runtime.
 * @returns Resolves when the test finishes.
 */
export const installMutationRuntime = async function installMutationRuntime(runTest: () => Promise<void>): Promise<void> {
  const base: Runtime = getRuntime();
  const copyState: CopyState = { active: magic0, beforeRename: null, calls: magic0, max: magic0, renameError: false, yield: false };
  const wrapped: typeof fs = wrapFs(base.fs);
  const extended: MutationRuntime = { ...base, copyState, fs: wrapped, randomBytes: zeroRandomBytes };
  await withRuntime(extended, runTest);
};
