import {
  armCleanup,
  boundResult,
  writeJob,
} from './job-store-ops.js';
import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import { errorMessage } from './errors.js';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';

export type JobExecutionConfig = { readonly dir: string; readonly maxResultBytes: number }
  & { readonly now: () => number; readonly ttlMs: number };
const finishJob = async (
  jobs: Ro<Map<string, JobRecord>>,
  job: Ro<JobRecord>,
  config: Ro<JobExecutionConfig>,
): Promise<void> => {
  const live: JobRecord | undefined = jobs.get(job.id);
  if (typeof live === 'undefined' || !Object.is(live, job)) {
    return;
  }
  const write: Promise<void> = writeJob(config.dir, live).catch(ignoreCleanupError);
  live.writing = write;
  await write;
  armCleanup(
    jobs,
    live.id,
    config.ttlMs,
  );
};
export const executeJob = async (
  jobs: Ro<Map<string, JobRecord>>,
  jobId: string,
  run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
  config: Ro<JobExecutionConfig>,
): Promise<void> => {
  const job: JobRecord | undefined = jobs.get(jobId);
  if (typeof job === 'undefined') {
    return;
  }
  try {
    const result: RenderedResult = await run(job.controller.signal);
    if (job.controller.signal.aborted) {
      job.state = 'cancelled';
    } else {
      job.state = 'completed';
      job.result = boundResult(result, config.maxResultBytes);
    }
  } catch (error: unknown) {
    job.state = job.controller.signal.aborted ? 'cancelled' : 'failed';
    job.error = errorMessage(error);
  } finally {
    job.finishedAt = config.now();
    await finishJob(
      jobs,
      job,
      config,
    );
  }
};
