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
    if (jobs.get(jobId) === job) {
      const write: Promise<void> = writeJob(config.dir, job).catch(ignoreCleanupError);
      job.writing = write;
      await write;
      armCleanup(
        jobs,
        job.id,
        config.ttlMs,
      );
    }
  }
};
