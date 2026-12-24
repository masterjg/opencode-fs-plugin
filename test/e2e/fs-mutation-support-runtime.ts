import type * as fs from 'node:fs/promises';
import {
  getRuntime,
  type Runtime,
  withRuntime,
} from '../../src/core/runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { isRecord } from '../values.js';
import { mv } from '../magic-numbers.js';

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

/** Checks whether a value carries copy instrumentation state. */
const isCopyState = (value: unknown): value is CopyState => isRecord(value)
  && typeof value.active === 'number'
  && typeof value.calls === 'number';

/** Checks whether a runtime carries the mutation copy state. */
const isMutationRuntime = (value: unknown): value is MutationRuntime => isRecord(value) && isCopyState(value.copyState);

/** Returns the current test's copy instrumentation. */
export const mutationState = function mutationState(): CopyState {
  const value: unknown = getRuntime();
  const state: CopyState | null = isMutationRuntime(value) ? value.copyState : null;
  if (state !== null) {
    return state;
  }
  throw new Error('mutation runtime state is unavailable');
};

/** Resets the copy instrumentation for one measured run. */
export const resetInstrumentation = (yieldCopies: boolean): void => {
  const state: CopyState = mutationState();
  state.active = mv('magic0');
  state.max = mv('magic0');
  state.calls = mv('magic0');
  state.yield = yieldCopies;
};

/** Yields once to the next macrotask. */
const yieldImmediate = async function yieldImmediate(): Promise<void> {
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
    setImmediate(resolve);
  });
};

/** Produces zero-filled random backing for deterministic fixtures. */
const zeroRandomBytes = (size: number): Buffer => Buffer.alloc(size);

/** Wraps a copyFile call with instrumentation. */
const instrumentCopy = async function instrumentCopy(
  target: FsView,
  args: DeepReadonly<Parameters<typeof fs.copyFile>>,
): Promise<void> {
  const state: CopyState = mutationState();
  state.active += mv('magic1');
  state.max = Math.max(state.max, state.active);
  state.calls += mv('magic1');
  if (state.yield) {
    await yieldImmediate();
  }
  try {
    await target.copyFile(...args);
  } finally {
    state.active -= mv('magic1');
  }
};

/** Wraps a rename call with instrumentation. */
const instrumentRename = async (target: FsView, args: RenameArgs): Promise<void> => {
  const { beforeRename }: CopyState = mutationState();
  if (beforeRename !== null) {
    await beforeRename(String(args[mv('magic0')]), String(args[mv('magic1')]));
  }
  if (mutationState().renameError) {
    const error: Error = new Error('EXDEV');
    throw Object.assign(error, { code: 'EXDEV' });
  }
  await target.rename(...args);
};

type FsView = DeepReadonly<typeof fs>;
type RenameArgs = DeepReadonly<Parameters<typeof fs.rename>>;

const wrapFs = (base: FsView): typeof fs => {
  const handlers = {
    copyFile: async (...args: DeepReadonly<Parameters<typeof fs.copyFile>>): Promise<void> => {
      await instrumentCopy(base, args);
    },
    rename: async (...args: DeepReadonly<Parameters<typeof fs.rename>>): Promise<void> => {
      await instrumentRename(base, args);
    },
  };
  return new Proxy(base, {
    get: (target: DeepReadonly<typeof fs>, property: string | symbol): unknown => {
      const handler: unknown = Reflect.get(handlers, property);
      return typeof handler === 'function' ? handler : Reflect.get(target, property);
    },
  });
};

/** Installs the mutation runtime for one test. */
export const installMutationRuntime = async function installMutationRuntime(
  runTest: () => Promise<void>,
): Promise<void> {
  const base: Runtime = getRuntime();
  const copyState: CopyState = {
    ...{ active: mv('magic0'), beforeRename: null },
    ...{ calls: mv('magic0'), max: mv('magic0') },
    ...{ renameError: false, yield: false },
  };
  const wrapped: typeof fs = wrapFs(base.fs);
  const extended: MutationRuntime = {
    ...base,
    copyState,
    fs: wrapped,
    randomBytes: zeroRandomBytes,
  };
  await withRuntime(extended, runTest);
};
