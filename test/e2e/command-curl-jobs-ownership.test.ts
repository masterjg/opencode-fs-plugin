import {
  checkOwnership,
  jobTools,
  sessionContext,
  startOwnedJob,
} from './command-curl-jobs-ownership-support.js';
import {
  type EditorTool,
  type Envelope,
  execEnvelope,
  suite,
  type SuiteCase,
} from './command-security-support.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type {
  FakeToolContext,
} from '../helpers.js';
import { jobManager } from './command-security-support-jobs.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RenderedResult } from '../../src/core/format.js';
import { temp } from './command-security-support-env.js';

const CASES: readonly SuiteCase[] = [
  [
    'scopes list, status, wait and cancel to the originating session',
    async (): Promise<void> => {
      const { mkdir, job } = await jobTools();
      const renamed1: FakeToolContext = sessionContext('ses_a');
      const renamed2: FakeToolContext = sessionContext('ses_b');
      const jobId: string = await startOwnedJob(mkdir, renamed1);
      await checkOwnership(
        job,
        jobId,
        renamed1,
        renamed2,
      );
    },
  ],
  [
    'rejects empty or missing session ids without creating a shared job',
    async (): Promise<void> => {
      const { mkdir, job } = await jobTools();
      const sourceSessionID: readonly (string | undefined)[] = ['', NO_VALUE];
      const probes: readonly (readonly [EditorTool, unknown])[] = [
        [mkdir, { background: true, path: 'no-session' }],
        [job, { list: true }],
      ];
      await eachSequential(sourceSessionID, async (sessionID: string | undefined): Promise<void> => {
        const context: FakeToolContext = sessionContext(sessionID);
        await eachSequential(probes, async ([tool, input]): Promise<void> => {
          const result: Envelope = await execEnvelope(
            tool,
            input,
            context,
          );
          expect(result.content).toMatch(/^ERROR: .*session/u);
          expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
        });
      });
    },
  ],
  [
    'rejects an explicitly empty owner at the manager boundary',
    async (): Promise<void> => {
      const dir: string = await temp('fs-jobs-owner-empty-');
      const manager = jobManager(dir);
      await expect(
        manager.start(
          'stat',
          async (): Promise<RenderedResult> => {
            await Promise.resolve();
            return { content: 'ok', metadata: {} };
          },
          '',
        ),
      ).rejects.toMatchObject({ code: 'invalid' });
      expect(manager.list('')).toEqual([]);
    },
  ],
];

suite('job ownership', CASES);
