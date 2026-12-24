import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectRefused,
  finished,
  jobManager,
  staticRun,
} from './command-security-support-jobs.js';
import {
  FOUR,
  NUMBER_512,
  ONE,
  THOUSAND,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { jsonRecordOf, withProperty } from '../values.js';
import {
  OCTAL_600,
  OCTAL_700,
  OCTAL_755,
} from '../../src/core/numbers-base.js';
import {
  outside,
  outsideTarget,
  temp,
} from './command-security-support-env.js';
import { type SuiteRun, suiteTable } from './command-security-support.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';

/** Extracts the low permission bits from a stat mode. */
const permissionBits = function permissionBits(mode: number): number {
  return mode % NUMBER_512;
};

const T1: unknown = [
  [
    'job status privacy',
    'uses private modes and never writes result content',
    withProperty('$hook', ZERO),
  ],
  [
    'job status privacy',
    'refuses a symlinked job directory and leaves the outside target unchanged',
    withProperty('$hook', ONE),
  ],
  [
    'job status privacy',
    'refuses a symlinked intermediate parent and leaves the outside target unchanged',
    withProperty('$hook', TWO),
  ],
  [
    'job status privacy',
    'supports an ordinary nested job directory',
    withProperty('$hook', THREE),
  ],
  [
    'job status privacy',
    'refuses the filesystem root as a job directory',
    withProperty('$hook', FOUR),
  ],
];

const MODE_HOOKS: readonly SuiteRun[] = [
  async function hook0(): Promise<void> {
    const dir: string = await temp('fs-jobs-mode-');
    await fs.chmod(dir, OCTAL_755);
    const manager = jobManager(dir);
    const job = await manager.start('cat', staticRun('SECRET-RESULT-CONTENT', { ok: true }));
    await manager.wait(job.id, THOUSAND);
    expect(permissionBits((await fs.stat(dir)).mode)).toBe(OCTAL_700);
    const file: string = path.join(dir, `${job.id}.json`);
    expect(permissionBits((await fs.stat(file)).mode)).toBe(OCTAL_600);
    const raw: string = await fs.readFile(file, 'utf8');
    expect(raw).not.toContain('SECRET-RESULT-CONTENT');
    const parsed: Record<string, unknown> = jsonRecordOf(raw, 'job status');
    expect(parsed).toMatchObject({ id: job.id, tool: 'cat' });
    expect(parsed).toMatchObject({ hasResult: true, state: 'completed' });
    expect(parsed).not.toHaveProperty('statusPath');
    expect(await fs.readdir(dir)).toEqual([`${job.id}.json`]);
  },
  async function hook1(): Promise<void> {
    const root: string = await temp('fs-jobs-symlink-');
    const target: string = await outsideTarget();
    const link: string = path.join(root, 'jobs-link');
    await fs.symlink(
      target,
      link,
      'dir',
    );
    const manager = jobManager(link);
    await expectRefused(manager, /symbolic link/u);
    expect(manager.list()).toEqual([]);
    expect(permissionBits((await fs.stat(target)).mode)).toBe(OCTAL_755);
    expect(await fs.readdir(target)).toHaveLength(ZERO);
  },
  async function hook2(): Promise<void> {
    const outsideValue = await outside();
    await fs.chmod(outsideValue.dir, OCTAL_755);
    const parent: string = path.join(await temp('fs-jobs-parent-symlink-'), 'parent');
    await fs.symlink(
      outsideValue.dir,
      parent,
      'dir',
    );
    const manager = jobManager(path.join(parent, 'jobs'));
    expect(manager.list()).toEqual([]);
    await expectRefused(manager, /symbolic link/u);
    expect(permissionBits((await fs.stat(outsideValue.dir)).mode)).toBe(OCTAL_755);
    expect(await fs.readdir(outsideValue.dir)).toEqual(['secret.txt']);
    expect(await pathExists(path.join(outsideValue.dir, 'jobs'))).toBe(false);
  },
  async function hook3(): Promise<void> {
    const dir: string = path.join(
      await temp('fs-jobs-nested-'),
      'a',
      'b',
    );
    const manager = jobManager(dir);
    const id: string = await finished(manager);
    expect(permissionBits((await fs.stat(dir)).mode)).toBe(OCTAL_700);
    expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
  },
  async function hook4(): Promise<void> {
    const manager = jobManager('/');
    await expectRefused(manager, /filesystem root/u);
    expect(manager.list()).toEqual([]);
  },
];
suiteTable(T1, MODE_HOOKS);
