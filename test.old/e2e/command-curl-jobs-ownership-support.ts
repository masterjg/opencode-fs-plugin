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
import { HUNDRED, THOUSAND } from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';

type JobTool = DeepReadonly<EditorTool>;
type ToolContext = DeepReadonly<FakeToolContext>;

/** Bound invocation helpers for one job tool and session context. */
interface JobApi {
  readonly invoke: (input: unknown) => Promise<Envelope>;
  readonly notFound: (input: unknown) => Promise<void>;
  readonly record: (input: unknown) => Promise<Record<string, unknown>>;
}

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
export const startOwnedJob = async (
  mkdir: DeepReadonly<EditorTool>,
  context: DeepReadonly<FakeToolContext>,
): Promise<string> => {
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

const jobApi = function jobApi(job: JobTool, context: ToolContext): JobApi {
  const invoke = async (input: unknown): Promise<Envelope> => await execEnvelope(
    job,
    input,
    context,
  );
  const record = async (input: unknown): Promise<Record<string, unknown>> => await execRecord({
    context,
    input,
    tool: job,
  });
  const notFound = async (input: unknown): Promise<void> => {
    const result: Envelope = await invoke(input);
    expect(result.content).toMatch(/^ERROR: job not found/u);
    expect(result.metadata).toMatchObject({ code: 'not-found', ok: false });
  };
  return {
    invoke,
    notFound,
    record,
  };
};

const waitRequest = function waitRequest(jobId: string, timeoutMs: number): Record<string, unknown> {
  return {
    id: jobId,
    timeoutMs,
    wait: true,
  };
};

/** Waits for an owned job and checks its completed result. */
const waitOwned = async (api: JobApi, jobId: string): Promise<void> => {
  const waited: Envelope = await api.invoke(waitRequest(jobId, THOUSAND));
  expect(waited.content).toContain('Directory created');
  expect(waited.metadata).toMatchObject({ state: 'completed', timedOut: false });
};

/** Asserts that another session cannot see or control a job. */
const expectForeignDenied = async (api: JobApi, jobId: string): Promise<void> => {
  const listing: Record<string, unknown> = await api.record({ list: true });
  const jobs: unknown[] = arrayOf(listing.jobs, 'jobs');
  expect(jobs).toEqual([]);
  await api.notFound({ id: jobId });
  await api.notFound({ cancel: true, id: jobId });
  const waited: Envelope = await api.invoke(waitRequest(jobId, HUNDRED));
  expect(waited.content).toMatch(/^ERROR: job not found/u);
  expect(waited.content).not.toContain('Directory created');
};

const jobIdOf = (entry: unknown): string => stringOf(recordOf(entry, 'job').id, 'job id');

/** Asserts that the owning session can list, inspect and cancel a completed job. */
const expectOwnedListed = async function expectOwnedListed(api: JobApi, jobId: string): Promise<void> {
  const listed: Record<string, unknown> = await api.record({ list: true });
  const ids: string[] = arrayOf(listed.jobs, 'jobs').map(jobIdOf);
  expect(ids).toContain(jobId);
  const status: Record<string, unknown> = await api.record({ id: jobId });
  expect(stringOf(status.state, 'state')).toBe('completed');
  const cancelled: Record<string, unknown> = await api.record({ cancel: true, id: jobId });
  expect(stringOf(cancelled.state, 'state')).toBe('completed');
};

/** Signature of the ownership assertions shared by ownership tests. */
export type OwnershipCheck = (
  job: JobTool,
  jobId: string,
  owner: ToolContext,
  foreign: ToolContext,
) => Promise<void>;

/** Runs the ownership, foreign-denial and listing assertions for one job. */
export const checkOwnership: OwnershipCheck = async function checkOwnership(
  job,
  jobId,
  owner,
  foreign,
): Promise<void> {
  const ownerApi: JobApi = jobApi(job, owner);
  const foreignApi: JobApi = jobApi(job, foreign);
  await waitOwned(ownerApi, jobId);
  await expectForeignDenied(foreignApi, jobId);
  await expectOwnedListed(ownerApi, jobId);
};
