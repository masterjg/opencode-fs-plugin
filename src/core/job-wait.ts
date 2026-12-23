import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import type { DeepReadonly } from './readonly.js';

/**
 * Waits for a job to finish or a timeout to expire.
 * @param job - Job record whose done promise is observed.
 * @param timeoutMs - Maximum wait duration.
 * @returns Resolves when done settles or the timer fires.
 */
export const waitForJob = async (job: DeepReadonly<JobRecord>, timeoutMs: number): Promise<void> => {
  await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
    const timer: NodeJS.Timeout = setTimeout(resolve, timeoutMs);
    const finish = (): void => {
      clearTimeout(timer);
      resolve();
    };
    job.done.then(finish, finish).catch(ignoreCleanupError);
  });
};
