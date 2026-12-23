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
import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';
import type { RenderedResult } from './format.js';

/**
 * Renders one JSON content body with its metadata.
 * @param value - Value serialized as JSON.
 * @param metadata - Result metadata.
 * @returns The rendered result.
 */
export const jsonResult = (value: object, metadata: DeepReadonly<Record<string, unknown>>): RenderedResult => ({
  content: JSON.stringify(
    value,
    null,
    TWO,
  ),
  metadata,
});

/**
 * Renders one job status, with optional extra fields in content and metadata.
 * @param status - Job status.
 * @param ok - Whether the request succeeded.
 * @param extra - Additional fields.
 * @returns The rendered result.
 */
const statusResult = (
  status: JobStatus,
  ok: boolean,
  extra: DeepReadonly<Record<string, unknown>> = {},
): RenderedResult => jsonResult(
  { ...status, ...extra },
  {
    jobId: status.id,
    ok,
    state: status.state,
    ...extra,
  },
);

/**
 * Lists jobs, rejecting a list request combined with id, wait, or cancel.
 * @param jobs - Job manager.
 * @param parsed - Parsed input.
 * @param owner - Session owner.
 * @returns The rendered job list.
 */
const jobListResult = (jobs: DeepReadonly<JobManager>, parsed: JobInput, owner: string): RenderedResult => {
  if (typeof parsed.id !== 'undefined' || (parsed.wait ?? false) || (parsed.cancel ?? false)) {
    throw new FsError('list cannot be combined with id, wait, or cancel.', 'invalid');
  }
  return jsonResult({ jobs: jobs.list(owner) }, { ok: true });
};

/**
 * Waits for one job and renders its result or current status.
 * @param request - Wait request.
 * @returns The rendered wait outcome.
 */
const jobWaitResult = async ({
  jobs,
  id,
  timeoutMs = NUMBER_600000,
  owner,
}: DeepReadonly<JobWaitRequest>): Promise<RenderedResult> => {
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

/**
 * Requires a non-empty job id for id-addressed requests.
 * @param parsed - Parsed input.
 * @returns The job id.
 */
const jobIdOf = (parsed: DeepReadonly<JobInput>): string => {
  const jobId: string | undefined = parsed.id;
  if (typeof jobId === 'undefined' || jobId.length === ZERO) {
    throw new FsError('job requires id or list.', 'invalid');
  }
  return jobId;
};

/**
 * Cancels one job and renders its current status.
 * @param jobs - Job manager.
 * @param parsed - Parsed input.
 * @param jobId - Job id.
 * @param owner - Session owner.
 * @returns The rendered status.
 */
const cancelResult = (
  jobs: DeepReadonly<JobManager>,
  parsed: DeepReadonly<JobInput>,
  jobId: string,
  owner: string,
): RenderedResult => {
  if (parsed.wait ?? false) {
    throw new FsError('cancel and wait are mutually exclusive.', 'invalid');
  }
  return statusResult(jobs.cancel(jobId, owner), true);
};

/**
 * Waits for or reports one job status.
 * @param jobs - Job manager.
 * @param parsed - Parsed input.
 * @param jobId - Job id.
 * @param owner - Session owner.
 * @returns The rendered result.
 */
const waitOrStatusResult = async (
  jobs: DeepReadonly<JobManager>,
  parsed: DeepReadonly<JobInput>,
  jobId: string,
  owner: string,
): Promise<RenderedResult> => {
  if (parsed.wait ?? false) {
    return await jobWaitResult({
      id: jobId,
      jobs,
      owner,
      timeoutMs: parsed.timeoutMs,
    });
  }
  return statusResult(jobs.status(jobId, owner), true);
};

/**
 * Dispatches one parsed `fs.job` request.
 * @param jobs - Job manager.
 * @param parsed - Parsed input.
 * @param owner - Session owner.
 * @returns The rendered result.
 */
export const dispatchJob = async (
  jobs: DeepReadonly<JobManager>,
  parsed: DeepReadonly<JobInput>,
  owner: string,
): Promise<RenderedResult> => {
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
