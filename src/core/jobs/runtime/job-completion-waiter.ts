
import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Waits for job completion using runtime timers for bounded waits.
 */
export class JobCompletionWaiter {
  private readonly dependencies: Ro<RuntimeJobCompletionWaiterDependencies>;

  /**
   * Creates the job completion waiter instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<RuntimeJobCompletionWaiterDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the wait operation.
   *
   * @param job The job input.
   * @param timeoutMs The timeout ms input.
   */
  public async wait(job: Ro<JobRecord>, timeoutMs: number): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout: Promise<void> = new Promise<void>((resolve: () => void): void => {
      timer = this.dependencies.runtime.setTimeout(resolve, timeoutMs);
    });
    try {
      await Promise.race([job.done, timeout]);
    } finally {
      this.dependencies.runtime.clearTimeout(timer);
    }
  }
}

/**
 * Collaborators required by the runtime job completion waiter.
 */
interface RuntimeJobCompletionWaiterDependencies {
  readonly runtime: Ro<Runtime>;
}
