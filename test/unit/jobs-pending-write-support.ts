import * as fs from 'node:fs/promises';
import {
  getRuntime,
  type Runtime,
  withRuntime,
} from '../../src/core/runtime.js';
import {
  magic1,
  magic2,
  magic60000,
} from '../magic-numbers.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { JobManager } from '../../src/core/jobs.js';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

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
        renames += magic1;
        if (renames === magic2) {
          gate.started();
          await gate.release;
        }
        await fs.rename(from, to);
      };
    },
  });
};

/**
 * Checks that disposal waits for an in-flight final status write.
 *
 * @returns Resolves after assertions finish.
 */
const observeDispose = async function observeDispose(
  manager: DeepReadonly<JobManager>,
  started: DeepReadonly<PromiseWithResolvers<boolean>>,
  release: DeepReadonly<PromiseWithResolvers<boolean>>,
): Promise<void> {
  await manager.start('stat', async (): Promise<RenderedResult> => await Promise.resolve(ok));
  await started.promise;
  let disposed: boolean = false;
  const disposal: Promise<void> = manager.dispose();
  const observed: Promise<void> = disposal.then((): void => {
    disposed = true;
  });
  await Promise.resolve();
  expect(disposed).toBe(false);
  release.resolve(true);
  await observed;
  expect(disposed).toBe(true);
};

export const disposeDuringWriteCase = async function disposeDuringWriteCase(): Promise<void> {
  const dir: string = await makeRoot('fs-jobs-pending-');
  runtimeRoots().push(dir);
  const base: Runtime = getRuntime();
  const started: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  const manager: JobManager = new JobManager({ dir, ttlMs: magic60000 });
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
