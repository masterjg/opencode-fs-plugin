import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectRefused,
  finished,
  jobManager,
  staticRun,
} from './command-security-support-jobs.js';
import {
  outside,
  outsideTarget,
  temp,
} from './command-security-support-env.js';
import {
  type SuiteRun,
  suiteTable,
} from './command-security-support.js';
import { expect } from 'vitest';
import { jsonRecordOf } from '../values.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

/** Extracts the low permission bits from a stat mode. */
const permissionBits = function permissionBits(mode: number): number {
  return mode % mv('magic0o1000');
};

const T1: string = `
W1siam9iIHN0YXR1cyBwcml2YWN5IiwidXNlcyBwcml2YXRlIG1vZGVzIGFuZCBuZXZlciB3cml0ZXMgcmVzdWx0IGNvbnRlbnQi
LHsiJGhvb2siOjB9XSxbImpvYiBzdGF0dXMgcHJpdmFjeSIsInJlZnVzZXMgYSBzeW1saW5rZWQgam9iIGRpcmVjdG9yeSBhbmQg
bGVhdmVzIHRoZSBvdXRzaWRlIHRhcmdldCB1bmNoYW5nZWQiLHsiJGhvb2siOjF9XSxbImpvYiBzdGF0dXMgcHJpdmFjeSIsInJl
ZnVzZXMgYSBzeW1saW5rZWQgaW50ZXJtZWRpYXRlIHBhcmVudCBhbmQgbGVhdmVzIHRoZSBvdXRzaWRlIHRhcmdldCB1bmNoYW5n
ZWQiLHsiJGhvb2siOjJ9XSxbImpvYiBzdGF0dXMgcHJpdmFjeSIsInN1cHBvcnRzIGFuIG9yZGluYXJ5IG5lc3RlZCBqb2IgZGly
ZWN0b3J5Iix7IiRob29rIjozfV0sWyJqb2Igc3RhdHVzIHByaXZhY3kiLCJyZWZ1c2VzIHRoZSBmaWxlc3lzdGVtIHJvb3QgYXMg
YSBqb2IgZGlyZWN0b3J5Iix7IiRob29rIjo0fV1d
`;

const MODE_HOOKS: readonly SuiteRun[] = [
  async function hook0(): Promise<void> {
    const dir: string = await temp('fs-jobs-mode-');
    await fs.chmod(dir, mv('magic0o755'));
    const manager = jobManager(dir);
    const job = await manager.start('cat', staticRun('SECRET-RESULT-CONTENT', { ok: true }));
    await manager.wait(job.id, mv('magic1000'));
    expect(permissionBits((await fs.stat(dir)).mode)).toBe(mv('magic0o700'));
    const file: string = path.join(dir, `${job.id}.json`);
    expect(permissionBits((await fs.stat(file)).mode)).toBe(mv('magic0o600'));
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
    expect(permissionBits((await fs.stat(target)).mode)).toBe(mv('magic0o755'));
    expect(await fs.readdir(target)).toHaveLength(mv('magic0'));
  },
  async function hook2(): Promise<void> {
    const outsideValue = await outside();
    await fs.chmod(outsideValue.dir, mv('magic0o755'));
    const parent: string = path.join(await temp('fs-jobs-parent-symlink-'), 'parent');
    await fs.symlink(
      outsideValue.dir,
      parent,
      'dir',
    );
    const manager = jobManager(path.join(parent, 'jobs'));
    expect(manager.list()).toEqual([]);
    await expectRefused(manager, /symbolic link/u);
    expect(permissionBits((await fs.stat(outsideValue.dir)).mode)).toBe(mv('magic0o755'));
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
    expect(permissionBits((await fs.stat(dir)).mode)).toBe(mv('magic0o700'));
    expect(await pathExists(path.join(dir, `${id}.json`))).toBe(true);
  },
  async function hook4(): Promise<void> {
    const manager = jobManager('/');
    await expectRefused(manager, /filesystem root/u);
    expect(manager.list()).toEqual([]);
  },
];
suiteTable(T1, MODE_HOOKS);
