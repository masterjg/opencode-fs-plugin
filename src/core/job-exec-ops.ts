import {
  armCleanup,
  boundResult,
  writeJob,
} from './job-store-ops.js';
import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import type { DeepReadonly } from './readonly.js';
import { errorMessage } from './errors.js';
import type { RenderedResult } from './format.js';

export interface JobExecutionConfig {
  readonly dir: string;
  readonly maxResultBytes: number;
  readonly now: () => number;
  readonly ttlMs: number;
}

/**
 * Records completion and arms cleanup for a job still present in the map.
 *
 * @param jobs - Job map.
 * @param job - Job record.
 * @param config - Execution settings.
 */
const finishJob = async (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  job: DeepReadonly<JobRecord>,
  config: DeepReadonly<JobExecutionConfig>,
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

/**
 * Runs a job body, records its result, and rewrites the status file.
 *
 * @param jobs - Job map.
 * @param jobId - Job id.
 * @param run - Job body.
 * @param config - Execution settings.
 * @returns Resolves after final cleanup is armed.
 */
export const executeJob = async function executeJob(
  jobs: DeepReadonly<Map<string, JobRecord>>,
  jobId: string,
  run: (signal: DeepReadonly<AbortSignal>) => Promise<RenderedResult>,
  config: DeepReadonly<JobExecutionConfig>,
): Promise<void> {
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
