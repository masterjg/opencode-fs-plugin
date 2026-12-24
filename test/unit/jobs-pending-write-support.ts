import * as fs from 'node:fs/promises';
import {
  getRuntime,
  type Runtime,
  withRuntime,
} from '../../src/core/runtime.js';
import {
  NUMBER_60000,
  ONE,
  TWO,
} from '../../src/core/numbers.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { JobManager } from '../../src/core/jobs.js';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

type Manager = DeepReadonly<JobManager>;
type Resolvers = DeepReadonly<PromiseWithResolvers<boolean>>;

/** Gates held by the paused filesystem wrapper. */
type PausedRename = Readonly<{ release: Promise<boolean>; started: () => void }>;

/** Wraps the runtime filesystem so the final status rename pauses. */
const pausedRenameFs = (base: DeepReadonly<Runtime>, gate: DeepReadonly<PausedRename>): typeof fs => {
  let renames: number = 0;
  return new Proxy(base.fs, {
    get(target: DeepReadonly<typeof fs>, property: string | symbol): unknown {
      if (property !== 'rename') {
        return Reflect.get(target, property);
      }
      return async (from: string, to: string): Promise<void> => {
        renames += ONE;
        if (renames === TWO) {
          gate.started();
          await gate.release;
        }
        await fs.rename(from, to);
      };
    },
  });
};

/** Checks that disposal waits for an in-flight final status write. */
const observeDispose = async (manager: Manager, started: Resolvers, release: Resolvers): Promise<void> => {
  await manager.start('stat', async (): Promise<RenderedResult> => await Promise.resolve(ok));
  await started.promise;
  let disposed: boolean = false;
  const observed: Promise<void> = manager.dispose().then((): void => {
    disposed = true;
  });
  await Promise.resolve();
  expect(disposed).toBe(false);
  release.resolve(true);
  await observed;
  expect(disposed).toBe(true);
};

export const disposeDuringWriteCase = async (): Promise<void> => {
  const dir: string = await makeRoot('fs-jobs-pending-');
  runtimeRoots().push(dir);
  const base: Runtime = getRuntime();
  const started: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  const manager: JobManager = new JobManager({ dir, ttlMs: NUMBER_60000 });
  runtimeCleanups().push(manager.dispose.bind(manager));
  const fsWithPause: typeof fs = pausedRenameFs(base, {
    release: release.promise,
    started: (): void => {
      started.resolve(true);
    },
  });
  await withRuntime({ ...base, fs: fsWithPause }, async (): Promise<void> => {
    try {
      await observeDispose(
        manager,
        started,
        release,
      );
    } finally {
      release.resolve(true);
    }
  });
};
