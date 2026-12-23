import type { DeepReadonly } from './readonly.js';
import type { JobRecord } from './job-helpers.js';

/**
 * Disposes all jobs and waits for pending status writes.
 * @param jobs - Job map to clear.
 * @param pendingWrites - Collected in-flight write promises.
 * @returns Resolves after pending writes settle.
 */
export const disposeJobs = async (
  jobs: DeepReadonly<Map<string, JobRecord>>,
  pendingWrites: DeepReadonly<Set<Promise<void>>>,
): Promise<void> => {
  for (const job of jobs.values()) {
    clearTimeout(job.timer);
    if (job.state === 'running') {
      job.controller.abort();
    }
    if (typeof job.writing !== 'undefined') {
      pendingWrites.add(job.writing);
    }
  }
  jobs.clear();
  const pending: Promise<void>[] = [...pendingWrites];
  await Promise.all(pending);
  for (const write of pending) {
    pendingWrites.delete(write);
  }
};
