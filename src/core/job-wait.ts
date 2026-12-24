import { ignoreCleanupError, type JobRecord } from './job-helpers.js';
import type { Ro } from './readonly.js';

export const waitForJob = async (job: Ro<JobRecord>, timeoutMs: number): Promise<void> => {
  await new Promise<void>((resolve: (value: Ro<void | PromiseLike<void>>) => void): void => {
    const timer: NodeJS.Timeout = setTimeout(resolve, timeoutMs);
    const finish = (): void => {
      clearTimeout(timer);
      resolve();
    };
    job.done.then(finish, finish).catch(ignoreCleanupError);
  });
};
