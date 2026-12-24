import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  failRun,
  jobManager,
  jobManagerAt,
  staticRun,
} from './command-security-support-jobs.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { jsonRecordOf } from '../values.js';
import { mv } from '../magic-numbers.js';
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
  return await manager.wait(job.id, mv('magic1000'));
};

const asciiMultibyteTest = async function asciiMultibyteTest(manager: DeepReadonly<JobManager>): Promise<void> {
  const ascii: JobWait = await capture(manager, { content: 'x'.repeat(mv('magic200')), metadata: { ok: true } });
  expect(ascii.result?.metadata).toMatchObject({ originalBytes: mv('magic200'), truncated: true });
  expect(ascii.result?.content.length).toBeLessThan(mv('magic200'));
  expect(ascii.result?.content.endsWith('[truncated]')).toBe(true);
  const multibyte: JobWait = await capture(manager, {
    content: `a${'é'.repeat(mv('magic100'))}`,
    metadata: { ok: true },
  });
  expect(multibyte.result?.metadata).toMatchObject({ originalBytes: mv('magic201'), truncated: true });
  expect(multibyte.result?.content.endsWith('[truncated]')).toBe(true);
};

const binaryTest = async function binaryTest(manager: DeepReadonly<JobManager>): Promise<void> {
  const binary: JobWait = await capture(manager, {
    content: 'A'.repeat(mv('magic200')),
    metadata: { encoding: 'base64' },
  });
  expect(binary.result).toMatchObject({
    content: '',
    metadata: { ...{ encoding: 'base64', originalBytes: mv('magic200') }, ...{ truncated: true } },
  });
};

const tinyResultTest = async (): Promise<void> => {
  const dir: string = await temp('fs-jobs-cap-tiny-');
  const tiny: JobManager = jobManager(dir, { maxResultBytes: mv('magic12') });
  const tinyJob = await tiny.start('cat', staticRun('x'.repeat(mv('magic20')), {}));
  const tinyWait: JobWait = await tiny.wait(tinyJob.id, mv('magic1000'));
  expect(tinyWait.result?.content).toBe('\n[truncated]');
};

const T1: string = `
W1siam9iIHN0YXR1cyBwcml2YWN5Iiwia2VlcHMgZXJyb3IgZGV0YWlsIGluIG1lbW9yeSBidXQgbm90IGluIHRoZSBzdGF0dXMg
ZmlsZSIseyIkaG9vayI6MH1dLFsiam9iIHN0YXR1cyBwcml2YWN5IiwiYm91bmRzIG9uZSByZW5kZXJlZCByZXN1bHQgYW5kIHJl
Y29yZHMgdHJ1bmNhdGlvbiBtZXRhZGF0YSIseyIkaG9vayI6MX1dXQ==
`;

suiteTable(T1, [
  async (): Promise<void> => {
    const dir: string = await temp('fs-jobs-error-');
    const manager = jobManager(dir);
    const sensitive: string = 'https://secret.example/token?value=1';
    const job = await manager.start('curl', failRun(sensitive));
    const waited = await manager.wait(job.id, mv('magic1000'));
    expect(waited.status).toMatchObject({ error: sensitive, state: 'failed' });
    const raw: string = await fs.readFile(path.join(dir, `${job.id}.json`), 'utf8');
    expect(raw).not.toContain(sensitive);
    const parsed: Record<string, unknown> = jsonRecordOf(raw, 'job status');
    expect(parsed).not.toHaveProperty('error');
    expect(parsed).not.toHaveProperty('statusPath');
  },
  async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-cap-', { maxResultBytes: mv('magic64') });
    await asciiMultibyteTest(manager);
    await binaryTest(manager);
    await tinyResultTest();
  },
]);
