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
  suiteTable,
} from './command-security-support.js';
import { jobManagerAt, staticRun } from './command-security-support-jobs.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { FakeToolContext } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { withProperty } from '../values.js';

const T1: unknown = [
  [
    'job ownership',
    'scopes list, status, wait and cancel to the originating session',
    withProperty('$hook', ZERO),
  ],
  [
    'job ownership',
    'rejects empty or missing session ids without creating a shared job',
    withProperty('$hook', ONE),
  ],
  [
    'job ownership',
    'rejects an explicitly empty owner at the manager boundary',
    withProperty('$hook', TWO),
  ],
];

const OWNERSHIP_HOOKS: readonly (() => Promise<void>)[] = [
  async function hook0(): Promise<void> {
    const { mkdir, job } = await jobTools();
    const owner: FakeToolContext = sessionContext('ses_a');
    const foreign: FakeToolContext = sessionContext('ses_b');
    const jobId: string = await startOwnedJob(mkdir, owner);
    await checkOwnership(
      job,
      jobId,
      owner,
      foreign,
    );
  },
  async function hook1(): Promise<void> {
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
        const content: string = result.content;
        expect(content).toMatch(/^ERROR: .*session/u);
        expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
      });
    });
  },
  async function hook2(): Promise<void> {
    const { manager } = await jobManagerAt('fs-jobs-owner-empty-');
    await expect(manager.start(
      'stat',
      staticRun('ok'),
      '',
    )).rejects.toMatchObject({ code: 'invalid' });
    expect(manager.list('')).toEqual([]);
  },
];
suiteTable(T1, OWNERSHIP_HOOKS);
