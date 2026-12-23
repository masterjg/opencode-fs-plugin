import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  JobManager,
  type JobStatus,
} from '../../src/core/jobs.js';
import {
  magic0o000,
  magic0o700,
} from '../magic-numbers.js';
import {
  track,
  trackRoot,
} from './jobs-support.js';
import { expect } from 'vitest';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';
import { runtimeRoots } from '../setup-runtime.js';

export const JOB_CASES_C: Map<string, () => Promise<void>> = new Map([
  [
    'fails to start when the status directory cannot be created',
    async (): Promise<void> => {
      const dir: string = trackRoot(await makeRoot('fs-jobs-file-'));
      const file: string = `${dir}/not-a-dir`;
      await fs.writeFile(file, 'x');
      const manager: JobManager = new JobManager({ dir: file });
      track(manager);
      const rejected: Promise<JobStatus> = manager.start('cp', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      await expect(rejected).rejects.toThrow();
      expect(manager.list()).toEqual([]);
    },
  ],
  [
    'reports an inaccessible status directory component',
    async (): Promise<void> => {
      const base: string = await makeRoot('fs-jobs-locked-');
      runtimeRoots().push(base);
      const locked: string = path.join(base, 'locked');
      await fs.mkdir(locked);
      await fs.chmod(locked, magic0o000);
      const manager: JobManager = new JobManager({ dir: path.join(locked, 'jobs') });
      track(manager);
      try {
        await expect(
          manager.start('cp', async (): Promise<RenderedResult> => {
            await Promise.resolve();
            return ok;
          }),
        ).rejects.toMatchObject({ code: 'access' });
        expect(manager.list()).toEqual([]);
      } catch (error: unknown) {
        await fs.chmod(locked, magic0o700);
        throw error;
      }
      await fs.chmod(locked, magic0o700);
    },
  ],
]);
