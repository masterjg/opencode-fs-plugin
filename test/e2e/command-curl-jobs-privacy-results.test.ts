import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import {
  magic100,
  magic1000,
  magic12,
  magic20,
  magic200,
  magic201,
  magic64,
} from '../magic-numbers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { jobManager } from './command-security-support-jobs.js';
import { jsonRecordOf } from '../values.js';
import type { RenderedResult } from '../../src/core/format.js';
import { temp } from './command-security-support-env.js';

/**
 * Runs one cat job to completion.
 *
 * @param manager - Job manager.
 * @param content - Rendered content.
 * @param metadata - Rendered metadata.
 * @returns The completed job wait.
 */
const capture = async function capture(
  manager: DeepReadonly<JobManager>,
  content: string,
  metadata: DeepReadonly<Record<string, unknown>>,
): Promise<JobWait> {
  const job: JobStatus = await manager.start('cat', async (): Promise<RenderedResult> => {
    await Promise.resolve();
    return { content, metadata };
  });
  return await manager.wait(job.id, magic1000);
};

const asciiMultibyteTest = async (manager: DeepReadonly<JobManager>): Promise<void> => {
  const ascii: JobWait = await capture(
    manager,
    'x'.repeat(magic200),
    { ok: true },
  );
  expect(ascii.result?.metadata).toMatchObject({ originalBytes: magic200, truncated: true });
  expect(ascii.result?.content.length).toBeLessThan(magic200);
  expect(ascii.result?.content.endsWith('[truncated]')).toBe(true);
  const multibyte: JobWait = await capture(
    manager,
    `a${'é'.repeat(magic100)}`,
    { ok: true },
  );
  expect(multibyte.result?.metadata).toMatchObject({ originalBytes: magic201, truncated: true });
  expect(multibyte.result?.content.endsWith('[truncated]')).toBe(true);
};

const binaryTest = async (manager: DeepReadonly<JobManager>): Promise<void> => {
  const binary: JobWait = await capture(
    manager,
    'A'.repeat(magic200),
    { encoding: 'base64' },
  );
  expect(binary.result).toMatchObject({
    content: '',
    metadata: {
      encoding: 'base64',
      originalBytes: magic200,
      truncated: true,
    },
  });
};

const tinyResultTest = async (): Promise<void> => {
  const tinyDir: string = await temp('fs-jobs-cap-tiny-');
  const tiny: JobManager = jobManager(tinyDir, { maxResultBytes: magic12 });
  const tinyJob = await tiny.start('cat', async (): Promise<RenderedResult> => {
    await Promise.resolve();
    return { content: 'x'.repeat(magic20), metadata: {} };
  });
  const tinyWait: JobWait = await tiny.wait(tinyJob.id, magic1000);
  expect(tinyWait.result?.content).toBe('\n[truncated]');
};

const CASES: readonly SuiteCase[] = [
  [
    'keeps error detail in memory but not in the status file',
    async (): Promise<void> => {
      const dir: string = await temp('fs-jobs-error-');
      const manager = jobManager(dir);
      const sensitive: string = 'https://secret.example/token?value=1';

      const job = await manager.start('curl', async (): Promise<never> => {
        await Promise.resolve();
        throw new Error(sensitive);
      });
      const waited = await manager.wait(job.id, magic1000);
      expect(waited.status).toMatchObject({ error: sensitive, state: 'failed' });

      const raw: string = await fs.readFile(path.join(dir, `${job.id}.json`), 'utf8');
      expect(raw).not.toContain(sensitive);
      const parsed: Record<string, unknown> = jsonRecordOf(raw, 'job status');
      expect(parsed).not.toHaveProperty('error');
      expect(parsed).not.toHaveProperty('statusPath');
    },
  ],
  [
    'bounds one rendered result and records truncation metadata',
    async (): Promise<void> => {
      const manager = jobManager(await temp('fs-jobs-cap-'), { maxResultBytes: magic64 });
      await asciiMultibyteTest(manager);
      await binaryTest(manager);
      await tinyResultTest();
    },
  ],
];

suite('job status privacy', CASES);
