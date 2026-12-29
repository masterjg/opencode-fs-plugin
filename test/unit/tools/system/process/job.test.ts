import { expect, it } from 'vitest';
import { CommandDispatcher as JobCommandDispatcher } from '@/tools/system/job/command-dispatcher.js';
import { FaultGuard as JobFaultGuard } from '@/tools/system/job/fault-guard.js';
import { Handler as JobHandler } from '@/tools/system/job/handler.js';
import type { Input as JobInput } from '@/tools/system/job/input.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { jobManagerSupport } from '@support/tools/system/process/job-manager-support.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import { JobTool } from '@/tools/system/job-tool.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { contextSupport as processContextSupport } from '@support/tools/system/process/context-support.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SessionOwner } from '@/tools/system/job/session-owner.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
const GUARDED_VALUE = 1;
const NUMERIC_SESSION_ID = 1;
const ZERO_START_TIME = 0;
const runningStatus = (): JobStatus => ({
  id: 'job_one',
  startedAt: ZERO_START_TIME,
  state: 'running',
  statusPath: '/tmp/job_one.json',
  tool: 'demo',
});
const INVALID_INPUTS: JobInput[] = [
  { id: 'job_one', list: true },
  { list: true, wait: true },
  { cancel: true, list: true },
  { wait: true },
  {},
  { id: '' },
  {
    cancel: true,
    id: 'job_one',
    wait: true,
  },
];
const parsed = (result: Ro<ToolResult>): unknown => JSON.parse(result.stdout.toString('utf8'));
const waitFixture = (wait: Ro<Omit<JobWait, 'status'>>): ReturnType<typeof jobManagerSupport.create> => {
  const status = runningStatus();
  return jobManagerSupport.create({
    status,
    wait: {
      ...wait,
      status,
    },
  });
};

it('resolves session owners and guards failures', async (): Promise<void> => {
  const owner = new SessionOwner();
  expect(owner.resolve({ sessionID: 'session-a' })).toBe('session-a');
  expect((): string => owner.resolve({ sessionID: '' })).toThrow('non-empty session id');
  expect((): string => owner.resolve({ sessionID: NUMERIC_SESSION_ID })).toThrow('non-empty session id');
  expect((): string => owner.resolve({})).toThrow('non-empty session id');
  const guard = new JobFaultGuard();
  expect(await guard.guard(async (): Promise<number> => await Promise.resolve(GUARDED_VALUE))).toBe(GUARDED_VALUE);
  await expect(guard.guard(async (): Promise<never> => {
    await Promise.resolve();
    throw new Error('boom');
  })).rejects.toMatchObject({ code: 'io' });
});

it('dispatches list and status commands', async (): Promise<void> => {
  const status = runningStatus();
  const fixture = jobManagerSupport.create({
    list: [status],
    status,
  });
  const dispatcher = new JobCommandDispatcher();
  const listed = await dispatcher.dispatch(
    fixture.manager,
    { list: true },
    'session-a',
  );
  expect(parsed(listed)).toEqual({ jobs: [status] });
  expect(listed.metadata).toEqual({ ok: true });
  const statusResult = await dispatcher.dispatch(
    fixture.manager,
    { id: 'job_one' },
    'session-a',
  );
  expect(statusResult.metadata).toEqual({
    jobId: 'job_one',
    ok: true,
    state: 'running',
  });
});

it('returns completed wait results with custom timeout', async (): Promise<void> => {
  const fixture = waitFixture({
    result: { content: 'finished', metadata: { source: 'test' } },
    timedOut: false,
  });
  const dispatcher = new JobCommandDispatcher();
  const waited = await dispatcher.dispatch(
    fixture.manager,
    {
      id: 'job_one',
      timeoutMs: processValues.delayMs,
      wait: true,
    },
    'session-a',
  );
  expect(waited.stdout.toString('utf8')).toBe('finished');
  expect(waited.metadata).toEqual({
    jobId: 'job_one',
    source: 'test',
    state: 'running',
    timedOut: false,
  });
  expect(fixture.records).toContain(`wait:job_one:${String(processValues.delayMs)}:session-a`);
});

it('uses the default wait timeout and cancels jobs', async (): Promise<void> => {
  const status = runningStatus();
  const fixture = jobManagerSupport.create({ status });
  const dispatcher = new JobCommandDispatcher();
  const defaultTimeout = await dispatcher.dispatch(
    fixture.manager,
    { id: 'job_one', wait: true },
    'session-a',
  );
  expect(defaultTimeout.metadata).toMatchObject({ timedOut: false });
  const cancelled = await dispatcher.dispatch(
    fixture.manager,
    { cancel: true, id: 'job_one' },
    'session-a',
  );
  expect(cancelled.metadata).toMatchObject({ ok: true });
  expect(fixture.records).toContain(`wait:job_one:${String(processValues.defaultTimeout)}:session-a`);
  expect(fixture.records).toContain('cancel:job_one:session-a');
});

it('reports timed-out waits', async (): Promise<void> => {
  const fixture = waitFixture({ timedOut: true });
  const dispatcher = new JobCommandDispatcher();
  const timedOut = await dispatcher.dispatch(
    fixture.manager,
    {
      id: 'job_one',
      wait: true,
    },
    'owner',
  );
  expect(timedOut.metadata).toEqual({
    jobId: 'job_one',
    ok: false,
    state: 'running',
    timedOut: true,
  });
  expect(parsed(timedOut)).toMatchObject({
    id: 'job_one',
    timedOut: true,
  });
});

it('rejects invalid job combinations', async (): Promise<void> => {
  const fixture = jobManagerSupport.create({ status: runningStatus() });
  const dispatcher = new JobCommandDispatcher();
  await Promise.all(INVALID_INPUTS.map(async (input: JobInput): Promise<void> => {
    await expect(dispatcher.dispatch(
      fixture.manager,
      input,
      'owner',
    )).rejects.toMatchObject({ code: 'invalid' });
  }));
});

it('runs job tool commands through the session-scoped handler', async (): Promise<void> => {
  const tool = new JobTool();
  toolMetadataSupport.assert(
    tool,
    'job',
    true,
    false,
    'background fs jobs',
  );
  const fixture = jobManagerSupport.create({ list: [runningStatus()] });
  const manager: Ro<JobManager> = fixture.manager;
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const payload = await tool.run(
      ctx,
      { list: true },
      {},
    );
    expect(JSON.parse(payload.stdout.toString('utf8'))).toEqual({ jobs: [runningStatus()] });
    expect(payload.metadata).toEqual({ ok: true });
    expect(fixture.records).toEqual(['list:session-job']);
  }, 'session-job', manager);
});

it('rejects job tool runs without a session id', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    await expect(new JobHandler().execute(ctx, { list: true }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
