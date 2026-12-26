import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  immediate,
  track,
  trackRoot,
} from './jobs-support.js';
import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import { expect } from 'vitest';
import { makeRoot } from '../helpers.js';
import { OCTAL_700 } from '../../src/core/numbers-base.js';
import { ZERO } from '../../src/core/numbers.js';

const badDirCase = async (): Promise<void> => {
  const dir: string = trackRoot(await makeRoot('fs-jobs-file-'));
  const file: string = `${dir}/not-a-dir`;
  await fs.writeFile(file, 'x');
  const manager: JobManager = new JobManager({ dir: file });
  track(manager);
  await expect(manager.start('cp', immediate())).rejects.toThrow();
  expect(manager.list()).toEqual([]);
};

const lockedDirCase: () => Promise<void> = async function lockedDirCase(): Promise<void> {
  const root: string = await makeRoot('fs-jobs-locked-');
  const base: string = trackRoot(root);
  const locked: string = `${base}/locked`;
  await fs.mkdir(locked);
  await fs.chmod(locked, ZERO);
  const manager: JobManager = new JobManager({ dir: path.join(locked, 'jobs') });
  track(manager);
  const restore: number = OCTAL_700;
  try {
    const rejected: Promise<JobStatus> = manager.start('cp', immediate());
    await expect(rejected).rejects.toMatchObject({ code: 'access' });
    expect(manager.list()).toEqual([]);
  } finally {
    await fs.chmod(locked, restore);
  }
};

export const JOB_CASES_C: Map<string, () => Promise<void>> = new Map([
  ['fails to start when the status directory cannot be created', badDirCase],
  ['reports an inaccessible status directory component', lockedDirCase],
]);
