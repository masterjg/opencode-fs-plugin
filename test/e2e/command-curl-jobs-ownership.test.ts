import * as path from 'node:path';
import {
  activate,
  temp,
  toolNamed,
} from './command-security-support-env.js';
import {
  arrayOf,
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  type EditorTool,
  type Envelope,
  execEnvelope,
  execRecord,
  suite,
  type SuiteCase,
} from './command-security-support.js';
import {
  type FakeToolContext,
  makePluginHarness,
  makeToolContext,
} from '../helpers.js';
import { magic100, magic1000 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { jobManager } from './command-security-support-jobs.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RenderedResult } from '../../src/core/format.js';

/**
 * Loads the plugin and returns its mkdir and job tools.
 *
 * @returns The registered tools.
 */
const jobTools = async function jobTools(): Promise<{ readonly job: EditorTool; readonly mkdir: EditorTool }> {
  const root: string = await temp('fs-jobs-owner-');
  const tools: readonly EditorTool[] = await activate(makePluginHarness(root, { jobDir: path.join(root, 'jobs') }));
  return { job: toolNamed(tools, 'job'), mkdir: toolNamed(tools, 'mkdir') };
};

/**
 * Builds a tool context for another session.
 *
 * @param sessionID - Session id for the context, or undefined for a missing one.
 * @returns The tool context.
 */
const sessionContext = function sessionContext(sessionID: string | undefined): FakeToolContext {
  const context: FakeToolContext = makeToolContext();
  if (sessionID === NO_VALUE) {
    Reflect.deleteProperty(context, 'sessionID');
    return context;
  }
  context.sessionID = sessionID;
  return context;
};

/**
 * Starts one owned background mkdir job and returns its id.
 *
 * @param mkdir - Mkdir tool.
 * @param context - Owning context.
 * @returns The job id.
 */
const startOwnedJob = async function startOwnedJob(
  mkdir: DeepReadonly<EditorTool>,
  context: DeepReadonly<FakeToolContext>,
): Promise<string> {
  const started: Envelope = await execEnvelope(
    mkdir,
    {
      background: true,
      path: 'owned',
      verbose: true,
    },
    context,
  );
  const payload: Record<string, unknown> = jsonRecordOf(started.content, 'mkdir start');
  return stringOf(payload.jobId, 'jobId');
};

/**
 * Waits for an owned job and checks its completed result.
 *
 * @param job - Job tool.
 * @param jobId - Job id.
 * @param context - Owning context.
 * @returns Nothing.
 */
const waitOwned = async function waitOwned(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
  const waited: Envelope = await execEnvelope(
    job,
    {
      id: jobId,
      timeoutMs: magic1000,
      wait: true,
    },
    context,
  );
  expect(waited.content).toContain('Directory created');
  expect(waited.metadata).toMatchObject({ state: 'completed', timedOut: false });
};

/**
 * Asserts that another session cannot see or control a job.
 *
 * @param job - Job tool.
 * @param jobId - Job id.
 * @param context - Foreign context.
 * @returns Nothing.
 */
const expectForeignDenied = async function expectForeignDenied(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
  const listed: Record<string, unknown> = await execRecord(
    job,
    { list: true },
    context,
  );
  expect(arrayOf(listed.jobs, 'jobs')).toEqual([]);
  const status: Envelope = await execEnvelope(
    job,
    { id: jobId },
    context,
  );
  expect(status.content).toMatch(/^ERROR: job not found/u);
  expect(status.metadata).toMatchObject({ code: 'not-found', ok: false });
  const cancelled: Envelope = await execEnvelope(
    job,
    { cancel: true, id: jobId },
    context,
  );
  expect(cancelled.content).toMatch(/^ERROR: job not found/u);
  const waited: Envelope = await execEnvelope(
    job,
    {
      id: jobId,
      timeoutMs: magic100,
      wait: true,
    },
    context,
  );
  expect(waited.content).toMatch(/^ERROR: job not found/u);
  expect(waited.content).not.toContain('Directory created');
};

/**
 * Asserts that the owning session can list, inspect and cancel a completed job.
 *
 * @param job - Job tool.
 * @param jobId - Job id.
 * @param context - Owning context.
 * @returns Nothing.
 */
const expectOwnedListed = async function expectOwnedListed(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
  const listed: Record<string, unknown> = await execRecord(
    job,
    { list: true },
    context,
  );
  const ids: string[] = arrayOf(listed.jobs, 'jobs').map((entry: unknown): string =>
    stringOf(recordOf(entry, 'job').id, 'job id'));
  expect(ids).toContain(jobId);
  const status: Record<string, unknown> = await execRecord(
    job,
    { id: jobId },
    context,
  );
  expect(stringOf(status.state, 'state')).toBe('completed');
  const cancelled: Record<string, unknown> = await execRecord(
    job,
    { cancel: true, id: jobId },
    context,
  );
  expect(stringOf(cancelled.state, 'state')).toBe('completed');
};

type OwnershipCheck = (
  job: DeepReadonly<EditorTool>,
  jobId: string,
  owner: DeepReadonly<FakeToolContext>,
  foreign: DeepReadonly<FakeToolContext>,
) => Promise<void>;

/** Runs the ownership, foreign-denial and listing assertions for one job. */
const checkOwnership: OwnershipCheck = async (
  job: DeepReadonly<EditorTool>,
  jobId: string,
  owner: DeepReadonly<FakeToolContext>,
  foreign: DeepReadonly<FakeToolContext>,
): Promise<void> => {
  await waitOwned(
    job,
    jobId,
    owner,
  );
  await expectForeignDenied(
    job,
    jobId,
    foreign,
  );
  await expectOwnedListed(
    job,
    jobId,
    owner,
  );
};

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
