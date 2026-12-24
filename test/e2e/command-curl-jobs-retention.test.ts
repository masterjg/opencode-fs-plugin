import * as path from 'node:path';
import {
  finished,
  finishMany,
  jobManagerAt,
  paused,
  staticRun,
} from './command-security-support-jobs.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { JobStatus } from '../../src/core/jobs.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { stringOf } from '../values.js';
import { suiteTable } from './command-security-support.js';

const T1: string = `
[["job retention cap","evicts the oldest finished job and removes its status file",{"$hook":0}],["job \
retention cap","keeps a running job while evicting finished ones",{"$hook":1}],["job retention cap",\
"rejects a new job when only running jobs fill the retained window",{"$hook":2}]]
`;

suiteTable(T1, [
  async (): Promise<void> => {
    const { dir, manager } = await jobManagerAt('fs-jobs-retained-', { retainedLimit: mv('magic3') });
    const ids: string[] = await finishMany(manager, mv('magic4'));
    const first: string = stringOf(ids[mv('magic0')], 'first job id');
    expect(manager.list()).toHaveLength(mv('magic3'));
    expect((): JobStatus => manager.status(first)).toThrow(/job not found/u);
    expect(await pathExists(path.join(dir, `${first}.json`))).toBe(false);
    await eachSequential(ids.slice(mv('magic1')), async (id: string): Promise<void> => {
      expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
    });
    expect(manager.status(stringOf(ids[mv('magic3')], 'last job id')).state).toBe('completed');
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-running-', { retainedLimit: mv('magic3') });
    const running = await paused(manager);
    await finished(manager);
    await finished(manager);
    await finished(manager);
    expect(manager.list().map((job: JobStatus): string => job.id)).toContain(running.job.id);
    expect(manager.status(running.job.id).state).toBe('running');
    running.release({ content: 'ok', metadata: { ok: true } });
    await manager.wait(running.job.id, mv('magic1000'));
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-full-', { limit: mv('magic4'), retainedLimit: mv('magic1') });
    const running = await paused(manager);
    await expect(manager.start('stat', staticRun('ok', { ok: true }))).rejects.toMatchObject({ code: 'busy' });
    const done = manager.wait(running.job.id, mv('magic1000'));
    running.release({ content: 'ok', metadata: { ok: true } });
    await done;
  },
]);
