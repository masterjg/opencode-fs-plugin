import * as path from 'node:path';
import {
  finished,
  jobManager,
  paused,
} from './command-security-support-jobs.js';
import {
  magic0,
  magic1,
  magic1000,
  magic2,
  magic3,
  magic4,
} from '../magic-numbers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { JobStatus } from '../../src/core/jobs.js';
import { pathExists } from '../helpers.js';
import type { RenderedResult } from '../../src/core/format.js';
import { stringOf } from '../values.js';
import { temp } from './command-security-support-env.js';

const CASES: readonly SuiteCase[] = [
  [
    'evicts the oldest finished job and removes its status file',
    async (): Promise<void> => {
      const dir: string = await temp('fs-jobs-retained-');
      const manager = jobManager(dir, { retainedLimit: magic3 });
      const ids: string[] = [];
      await eachSequential([
        magic0,
        magic1,
        magic2,
        magic3,
      ], async (): Promise<void> => {
        ids.push(await finished(manager));
      });

      const first: string = stringOf(ids[magic0], 'first job id');
      expect(manager.list()).toHaveLength(magic3);
      expect((): JobStatus => manager.status(first)).toThrow(/job not found/u);
      expect(await pathExists(path.join(dir, `${first}.json`))).toBe(false);
      await eachSequential(ids.slice(magic1), async (id: string): Promise<void> => {
        expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
      });
      expect(manager.status(stringOf(ids[magic3], 'last job id')).state).toBe('completed');
    },
  ],
  [
    'keeps a running job while evicting finished ones',
    async (): Promise<void> => {
      const manager = jobManager(await temp('fs-jobs-running-'), { retainedLimit: magic3 });
      const running = await paused(manager);
      await finished(manager);
      await finished(manager);
      await finished(manager);

      expect(manager.list().map((job: JobStatus): string => job.id)).toContain(running.job.id);
      expect(manager.status(running.job.id).state).toBe('running');
      running.release({ content: 'ok', metadata: { ok: true } });
      await manager.wait(running.job.id, magic1000);
    },
  ],
  [
    'rejects a new job when only running jobs fill the retained window',
    async (): Promise<void> => {
      const manager = jobManager(await temp('fs-jobs-full-'), { limit: magic4, retainedLimit: magic1 });
      const running = await paused(manager);

      await expect(
        manager.start('stat', async (): Promise<RenderedResult> => {
          await Promise.resolve();
          return { content: 'ok', metadata: { ok: true } };
        }),
      ).rejects.toMatchObject({ code: 'busy' });
      const done = manager.wait(running.job.id, magic1000);
      running.release({ content: 'ok', metadata: { ok: true } });
      await done;
    },
  ],
];

suite('job retention cap', CASES);
