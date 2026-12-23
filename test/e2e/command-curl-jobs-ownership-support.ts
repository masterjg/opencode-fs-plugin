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
} from './command-security-support.js';
import {
  type FakeToolContext,
  makePluginHarness,
  makeToolContext,
} from '../helpers.js';
import { magic100, magic1000 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';

/** Loads the plugin and returns its mkdir and job tools. */
export const jobTools = async function jobTools(): Promise<{ readonly job: EditorTool; readonly mkdir: EditorTool }> {
  const root: string = await temp('fs-jobs-owner-');
  const tools: readonly EditorTool[] = await activate(makePluginHarness(root, { jobDir: path.join(root, 'jobs') }));
  return { job: toolNamed(tools, 'job'), mkdir: toolNamed(tools, 'mkdir') };
};

/** Builds a tool context for another session. */
export const sessionContext = function sessionContext(sessionID: string | undefined): FakeToolContext {
  const context: FakeToolContext = makeToolContext();
  if (sessionID === NO_VALUE) {
    Reflect.deleteProperty(context, 'sessionID');
    return context;
  }
  context.sessionID = sessionID;
  return context;
};

/** Starts one owned background mkdir job and returns its id. */
export const startOwnedJob = async function startOwnedJob(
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

/** Waits for an owned job and checks its completed result. */
export const waitOwned = async function waitOwned(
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
const expectForeignListAndStatus = async function expectForeignListAndStatus(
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
};
const expectForeignCancelAndWait = async function expectForeignCancelAndWait(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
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

/** Asserts that another session cannot see or control a job. */
export const expectForeignDenied = async function expectForeignDenied(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
  await expectForeignListAndStatus(
    job,
    jobId,
    context,
  );
  await expectForeignCancelAndWait(
    job,
    jobId,
    context,
  );
};
const jobIdOf = (entry: unknown): string => stringOf(recordOf(entry, 'job').id, 'job id');

/** Asserts that the owning session can list, inspect and cancel a completed job. */
export const expectOwnedListed = async function expectOwnedListed(
  job: DeepReadonly<EditorTool>,
  jobId: string,
  context: DeepReadonly<FakeToolContext>,
): Promise<void> {
  const listed: Record<string, unknown> = await execRecord(
    job,
    { list: true },
    context,
  );
  const ids: string[] = arrayOf(listed.jobs, 'jobs').map(jobIdOf);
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
export type OwnershipCheck = (
  job: DeepReadonly<EditorTool>,
  jobId: string,
  owner: DeepReadonly<FakeToolContext>,
  foreign: DeepReadonly<FakeToolContext>,
) => Promise<void>;

/** Runs the ownership, foreign-denial and listing assertions for one job. */
export const checkOwnership: OwnershipCheck = async (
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
