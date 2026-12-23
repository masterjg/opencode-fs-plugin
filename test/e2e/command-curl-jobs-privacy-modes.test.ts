import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectRefused,
  finished,
  jobManager,
} from './command-security-support-jobs.js';
import {
  magic0,
  magic0o1000,
  magic0o600,
  magic0o700,
  magic0o755,
  magic1000,
} from '../magic-numbers.js';
import {
  outside,
  outsideTarget,
  temp,
} from './command-security-support-env.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { expect } from 'vitest';
import { jsonRecordOf } from '../values.js';
import { pathExists } from '../helpers.js';
import type { RenderedResult } from '../../src/core/format.js';

/**
 * Extracts the low permission bits from a stat mode.
 *
 * @param mode - File mode.
 * @returns The permission bits.
 */
const permissionBits = function permissionBits(mode: number): number {
  return mode % magic0o1000;
};

const CASES: readonly SuiteCase[] = [
  [
    'uses private modes and never writes result content',
    async (): Promise<void> => {
      const dir: string = await temp('fs-jobs-mode-');
      await fs.chmod(dir, magic0o755);
      const manager = jobManager(dir);

      const secret: RenderedResult = { content: 'SECRET-RESULT-CONTENT', metadata: { ok: true } };
      const job = await manager.start('cat', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return secret;
      });
      await manager.wait(job.id, magic1000);

      expect(permissionBits((await fs.stat(dir)).mode)).toBe(magic0o700);
      const file: string = path.join(dir, `${job.id}.json`);
      expect(permissionBits((await fs.stat(file)).mode)).toBe(magic0o600);
      const raw: string = await fs.readFile(file, 'utf8');
      expect(raw).not.toContain('SECRET-RESULT-CONTENT');
      const parsed: Record<string, unknown> = jsonRecordOf(raw, 'job status');
      expect(parsed).toMatchObject({ id: job.id, tool: 'cat' });
      expect(parsed).toMatchObject({ hasResult: true, state: 'completed' });
      expect(parsed).not.toHaveProperty('statusPath');
      expect(await fs.readdir(dir)).toEqual([`${job.id}.json`]);
    },
  ],
  [
    'refuses a symlinked job directory and leaves the outside target unchanged',
    async (): Promise<void> => {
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
      expect(permissionBits((await fs.stat(target)).mode)).toBe(magic0o755);
      expect(await fs.readdir(target)).toHaveLength(magic0);
    },
  ],
  [
    'refuses a symlinked intermediate parent and leaves the outside target unchanged',
    async (): Promise<void> => {
      const outsideValue = await outside();
      await fs.chmod(outsideValue.dir, magic0o755);
      const parent: string = path.join(await temp('fs-jobs-parent-symlink-'), 'parent');
      await fs.symlink(
        outsideValue.dir,
        parent,
        'dir',
      );

      const manager = jobManager(path.join(parent, 'jobs'));
      expect(manager.list()).toEqual([]);
      await expectRefused(manager, /symbolic link/u);

      expect(permissionBits((await fs.stat(outsideValue.dir)).mode)).toBe(magic0o755);
      expect(await fs.readdir(outsideValue.dir)).toEqual(['secret.txt']);
      expect(await pathExists(path.join(outsideValue.dir, 'jobs'))).toBe(false);
    },
  ],
  [
    'supports an ordinary nested job directory',
    async (): Promise<void> => {
      const dir: string = path.join(
        await temp('fs-jobs-nested-'),
        'a',
        'b',
      );
      const manager = jobManager(dir);
      const id: string = await finished(manager);

      expect(permissionBits((await fs.stat(dir)).mode)).toBe(magic0o700);
      expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
    },
  ],
  [
    'refuses the filesystem root as a job directory',
    async (): Promise<void> => {
      const manager = jobManager('/');
      await expectRefused(manager, /filesystem root/u);
      expect(manager.list()).toEqual([]);
    },
  ],
];

suite('job status privacy', CASES);
