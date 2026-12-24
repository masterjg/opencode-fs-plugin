import type { JobInput, JobWaitRequest } from './job-tool-schema.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from './jobs.js';
import {
  NUMBER_600000,
  TWO,
  ZERO,
} from './numbers.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';
export const jsonResult = (value: object, metadata: Ro<Record<string, unknown>>): RenderedResult => ({
  content: JSON.stringify(
    value,
    null,
    TWO,
  ),
  metadata,
});
const statusResult = (
  status: JobStatus,
  ok: boolean,
  extra: Ro<Record<string, unknown>> = {},
): RenderedResult => jsonResult(
  { ...status, ...extra },
  {
    jobId: status.id,
    ok,
    state: status.state,
    ...extra,
  },
);
const jobListResult = (jobs: Ro<JobManager>, parsed: JobInput, owner: string): RenderedResult => {
  if (typeof parsed.id !== 'undefined' || (parsed.wait ?? false) || (parsed.cancel ?? false)) {
    throw new FsError('list cannot be combined with id, wait, or cancel.', 'invalid');
  }
  return jsonResult({ jobs: jobs.list(owner) }, { ok: true });
};
const jobWaitResult = async (request: Ro<JobWaitRequest>): Promise<RenderedResult> => {
  const { jobs, id } = request;
  const { timeoutMs = NUMBER_600000, owner } = request;
  const waited: JobWait = await jobs.wait(
    id,
    timeoutMs,
    owner,
  );
  const result: RenderedResult | undefined = waited.result;
  if (typeof result !== 'undefined') {
    return {
      content: result.content,
      metadata: {
        ...result.metadata,
        jobId: waited.status.id,
        state: waited.status.state,
        timedOut: waited.timedOut,
      },
    };
  }
  return statusResult(
    waited.status,
    false,
    { timedOut: waited.timedOut },
  );
};
const jobIdOf = (parsed: Ro<JobInput>): string => {
  const jobId: string | undefined = parsed.id;
  if (typeof jobId === 'undefined' || jobId.length === ZERO) {
    throw new FsError('job requires id or list.', 'invalid');
  }
  return mk(jobId, /m1i/u);
};
const cancelResult = (jobs: Ro<JobManager>, parsed: Ro<JobInput>, jobId: string, owner: string): RenderedResult => {
  if (parsed.wait ?? false) {
    throw new FsError('cancel and wait are mutually exclusive.', 'invalid');
  }
  return mk(statusResult(jobs.cancel(jobId, owner), true), /m1ji/u);
};
const waitOrStatusResult = async (
  jobs: Exclude<Extract<Exclude<Extract<Ro<JobManager>, unknown>, never>, unknown>, never>,
  parsed: Exclude<Extract<Exclude<Extract<Ro<JobInput>, unknown>, never>, unknown>, never>,
  jobId: string,
  owner: string,
): Promise<RenderedResult> => {
  if (parsed.wait ?? false) {
    return await jobWaitResult({ ...{ id: jobId, jobs }, ...{ owner, timeoutMs: parsed.timeoutMs } });
  }
  return statusResult(jobs.status(jobId, owner), true);
};
export const dispatchJob = async (
  jobs: Extract<Exclude<Extract<Ro<JobManager>, unknown>, never>, unknown>,
  parsed: Ro<JobInput>,
  owner: string,
): Exclude<Extract<Promise<RenderedResult>, unknown>, never> => {
  if (parsed.list ?? false) {
    return jobListResult(
      jobs,
      parsed,
      owner,
    );
  }
  const jobId: string = jobIdOf(parsed);
  if (parsed.cancel ?? false) {
    return cancelResult(
      jobs,
      parsed,
      jobId,
      owner,
    );
  }
  return await waitOrStatusResult(
    jobs,
    parsed,
    jobId,
    owner,
  );
};
