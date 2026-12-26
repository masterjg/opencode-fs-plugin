import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import { fs } from './runtime.js';
import type { Ro } from './readonly.js';

type TimerArmer = (
  jobs: Ro<Map<string, JobRecord>>,
  jobId: string,
  ttlMs: number,
) => void;
type TimerFire = (job: Ro<JobRecord>, jobs: Ro<Map<string, JobRecord>>) => void;
const armTimer = (
  jobs: Ro<Map<string, JobRecord>>,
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
    fire(job, jobs);
  }, ttlMs);
  job.timer.unref();
};
const armWith = function armWith(fire: TimerFire, clear: boolean): TimerArmer {
  return (jobs, jobId, ttlMs): void => {
    armTimer(
      jobs,
      jobId,
      ttlMs,
      fire,
      clear,
    );
  };
};
export const armCleanup: TimerArmer = armWith((job, jobs): void => {
  jobs.delete(job.id);
  fs.rm(job.statusPath, { force: true }).catch(ignoreCleanupError);
}, true);
export const armRunningDeadline: TimerArmer = armWith((job): void => {
  job.controller.abort();
}, false);
