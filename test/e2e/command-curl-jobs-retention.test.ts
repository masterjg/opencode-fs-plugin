import * as path from 'node:path';
import {
  finished,
  finishMany,
  jobManagerAt,
  paused,
  staticRun,
} from './command-security-support-jobs.js';
import {
  FOUR,
  ONE,
  THOUSAND,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { stringOf, withProperty } from '../values.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { JobStatus } from '../../src/core/jobs.js';
import { pathExists } from '../helpers.js';
import { suiteTable } from './command-security-support.js';

const T1: unknown = [
  [
    'job retention cap',
    'evicts the oldest finished job and removes its status file',
    withProperty('$hook', ZERO),
  ],
  [
    'job retention cap',
    'keeps a running job while evicting finished ones',
    withProperty('$hook', ONE),
  ],
  [
    'job retention cap',
    'rejects a new job when only running jobs fill the retained window',
    withProperty('$hook', TWO),
  ],
];

suiteTable(T1, [
  async (): Promise<void> => {
    const { dir, manager } = await jobManagerAt('fs-jobs-retained-', { retainedLimit: THREE });
    const ids: string[] = await finishMany(manager, FOUR);
    const first: string = stringOf(ids[ZERO], 'first job id');
    expect(manager.list()).toHaveLength(THREE);
    expect((): JobStatus => manager.status(first)).toThrow(/job not found/u);
    expect(await pathExists(path.join(dir, `${first}.json`))).toBe(false);
    await eachSequential(ids.slice(ONE), async (id: string): Promise<void> => {
      expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
    });
    expect(manager.status(stringOf(ids[THREE], 'last job id')).state).toBe('completed');
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-running-', { retainedLimit: THREE });
    const running = await paused(manager);
    await finished(manager);
    await finished(manager);
    await finished(manager);
    expect(manager.list().map((job: JobStatus): string => job.id)).toContain(running.job.id);
    expect(manager.status(running.job.id).state).toBe('running');
    running.release({ content: 'ok', metadata: { ok: true } });
    await manager.wait(running.job.id, THOUSAND);
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-full-', { limit: FOUR, retainedLimit: ONE });
    const running = await paused(manager);
    await expect(manager.start('stat', staticRun('ok', { ok: true }))).rejects.toMatchObject({ code: 'busy' });
    const done = manager.wait(running.job.id, THOUSAND);
    running.release({ content: 'ok', metadata: { ok: true } });
    await done;
  },
]);
