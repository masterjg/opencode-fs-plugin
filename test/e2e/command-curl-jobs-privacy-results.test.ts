import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  failRun,
  jobManager,
  jobManagerAt,
  staticRun,
} from './command-security-support-jobs.js';
import {
  HUNDRED,
  NUMBER_64,
  ONE,
  THOUSAND,
  TWELVE,
  TWENTY,
  ZERO,
} from '../../src/core/numbers.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import { jsonRecordOf, withProperty } from '../values.js';
import { NUMBER_200, NUMBER_201 } from '../numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { suiteTable } from './command-security-support.js';
import { temp } from './command-security-support-env.js';

/** A captured job body with its metadata. */
type CapturedBody = Readonly<{
  content: string;
  metadata: DeepReadonly<Record<string, unknown>>;
}>;

/** Runs one cat job to completion. */
const capture = async function capture(
  manager: DeepReadonly<JobManager>,
  body: Readonly<CapturedBody>,
): Promise<JobWait> {
  const job: JobStatus = await manager.start('cat', staticRun(body.content, body.metadata));
  return await manager.wait(job.id, THOUSAND);
};

const asciiMultibyteTest = async function asciiMultibyteTest(manager: DeepReadonly<JobManager>): Promise<void> {
  const ascii: JobWait = await capture(manager, { content: 'x'.repeat(NUMBER_200), metadata: { ok: true } });
  expect(ascii.result?.metadata).toMatchObject({ originalBytes: NUMBER_200, truncated: true });
  expect(ascii.result?.content.length).toBeLessThan(NUMBER_200);
  expect(ascii.result?.content.endsWith('[truncated]')).toBe(true);
  const multibyte: JobWait = await capture(manager, {
    content: `a${'é'.repeat(HUNDRED)}`,
    metadata: { ok: true },
  });
  expect(multibyte.result?.metadata).toMatchObject({ originalBytes: NUMBER_201, truncated: true });
  expect(multibyte.result?.content.endsWith('[truncated]')).toBe(true);
};

const binaryTest = async function binaryTest(manager: DeepReadonly<JobManager>): Promise<void> {
  const binary: JobWait = await capture(manager, {
    content: 'A'.repeat(NUMBER_200),
    metadata: { encoding: 'base64' },
  });
  expect(binary.result).toMatchObject({
    content: '',
    metadata: { ...{ encoding: 'base64', originalBytes: NUMBER_200 }, ...{ truncated: true } },
  });
};

const tinyResultTest = async (): Promise<void> => {
  const dir: string = await temp('fs-jobs-cap-tiny-');
  const tiny: JobManager = jobManager(dir, { maxResultBytes: TWELVE });
  const tinyJob = await tiny.start('cat', staticRun('x'.repeat(TWENTY), {}));
  const tinyWait: JobWait = await tiny.wait(tinyJob.id, THOUSAND);
  expect(tinyWait.result?.content).toBe('\n[truncated]');
};

const T1: unknown = [
  [
    'job status privacy',
    'keeps error detail in memory but not in the status file',
    withProperty('$hook', ZERO),
  ],
  [
    'job status privacy',
    'bounds one rendered result and records truncation metadata',
    withProperty('$hook', ONE),
  ],
];

suiteTable(T1, [
  async (): Promise<void> => {
    const dir: string = await temp('fs-jobs-error-');
    const manager = jobManager(dir);
    const sensitive: string = 'https://secret.example/token?value=1';
    const job = await manager.start('curl', failRun(sensitive));
    const waited = await manager.wait(job.id, THOUSAND);
    expect(waited.status).toMatchObject({ error: sensitive, state: 'failed' });
    const raw: string = await fs.readFile(path.join(dir, `${job.id}.json`), 'utf8');
    expect(raw).not.toContain(sensitive);
    const parsed: Record<string, unknown> = jsonRecordOf(raw, 'job status');
    expect(parsed).not.toHaveProperty('error');
    expect(parsed).not.toHaveProperty('statusPath');
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-cap-', { maxResultBytes: NUMBER_64 });
    await asciiMultibyteTest(manager);
    await binaryTest(manager);
    await tinyResultTest();
  },
]);
