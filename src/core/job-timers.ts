import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';

type TimerArmer = (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
) => void;
type TimerFire = (job: DeepReadonly<JobRecord>) => void;

/**
 * Arms the per-job timer, replacing any prior one when asked.
 * @param jobs - Job map.
 * @param jobId - Job id.
 * @param ttlMs - Timer delay.
 * @param fire - Callback receiving the job.
 * @param clear - Clear an existing timer first.
 */
const armTimer = (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
  fire: TimerFire,
  clear: boolean,
): void => {
  const job: JobRecord | undefined = jobs.get(jobId);
  if (typeof job === 'undefined') {
    return;
  }
  if (clear) {
    clearTimeout(job.timer);
  }
  job.timer = setTimeout((): void => {
    fire(job);
  }, ttlMs);
  job.timer.unref();
};

/**
 * Arms a cleanup timer for a job.
 * @param jobs - Job map.
 * @param jobId - Job id.
 * @param ttlMs - Retention time.
 */
export const armCleanup: TimerArmer = (jobs, jobId, ttlMs) => armTimer(
  jobs,
  jobId,
  ttlMs,
  (job: DeepReadonly<JobRecord>): void => {
    jobs.delete(job.id);
    fs.rm(job.statusPath, { force: true }).catch(ignoreCleanupError);
  },
  true,
);

/**
 * Arms the running deadline timer for a job.
 * @param jobs - Job map.
 * @param jobId - Job id.
 * @param ttlMs - Running deadline.
 */
export const armRunningDeadline: TimerArmer = (jobs, jobId, ttlMs) => armTimer(
  jobs,
  jobId,
  ttlMs,
  (job: DeepReadonly<JobRecord>): void => {
    job.controller.abort();
  },
  false,
);
