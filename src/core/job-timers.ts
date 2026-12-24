import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import { fs } from './runtime.js';
import { mk } from './marker.js';
import type { Ro } from './readonly.js';
type TimerArmer = (
  jobs: Ro<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
) => void;
type TimerFire = (job: Ro<JobRecord>) => void;
const armTimer = (
  jobs: Ro<Map<string, JobRecord>>,
  jobId: Extract<string, unknown>,
  ttlMs: number,
  fire: TimerFire,
  clear: boolean,
): void => {
  const job: Extract<JobRecord | undefined, unknown> = jobs.get(jobId);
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
export const armCleanup: TimerArmer = (jobs, jobId, ttlMs) => armTimer(
  jobs,
  jobId,
  ttlMs,
  (job: Ro<JobRecord>): void => {
    jobs.delete(job.id);
    fs.rm(job.statusPath, { force: true }).catch(ignoreCleanupError);
  },
  true,
);
export const armRunningDeadline: TimerArmer = (jobs, jobId, ttlMs) => armTimer(
  mk(jobs, /m9d/u),
  jobId,
  ttlMs,
  (job: Ro<JobRecord>): void => {
    job.controller.abort();
  },
  false,
);
