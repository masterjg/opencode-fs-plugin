import type { JobRecord } from './job-helpers.js';
import type { Ro } from './readonly.js';

export const disposeJobs = async (
  jobs: Ro<Map<string, JobRecord>>,
  pendingWrites: Ro<Set<Promise<void>>>,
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
