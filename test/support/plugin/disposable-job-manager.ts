import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { NO_VALUE } from '@/core/no-value.js';
import { RecordingCounts } from '@support/recording-counts.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Job manager double recording disposal and optionally failing on it.
 */
export class DisposableJobManager implements JobManager {
  public disposeCalls: number = RecordingCounts.initial;

  private readonly failureMessage: string | undefined = NO_VALUE;

  /**
   * Creates the disposable job manager instance.
   *
   * @param failure The failure input.
   */
  public constructor(failure?: Ro<Error>) {
    this.failureMessage = typeof failure === 'undefined' ? NO_VALUE : failure.message;
  }

  /**
   * Handles the cancel operation.
   *
   * @returns The resulting value.
   */
  public cancel(): JobStatus {
    return this.unused('cancel');
  }

  /**
   * Handles the dispose operation.
   */
  public async dispose(): Promise<void> {
    this.disposeCalls += RecordingCounts.perEvent;
    await Promise.resolve();
    if (typeof this.failureMessage !== 'undefined') {
      throw new Error(this.failureMessage);
    }
  }

  /**
   * Handles the list operation.
   *
   * @returns The resulting value.
   */
  public list(): JobStatus[] {
    return this.unused('list');
  }

  /**
   * Starts the configured value.
   *
   * @returns The resulting value.
   */
  public async start(): Promise<JobStatus> {
    await Promise.resolve();
    return this.unused('start');
  }

  /**
   * Handles the status operation.
   *
   * @returns The resulting value.
   */
  public status(): JobStatus {
    return this.unused('status');
  }

  /**
   * Handles the wait operation.
   *
   * @returns The resulting value.
   */
  public async wait(): Promise<JobWait> {
    await Promise.resolve();
    return this.unused('wait');
  }

  /**
   * Handles the unused operation.
   *
   * @param name The name input.
   */
  private unused(name: string): never {
    throw new Error(`job manager ${name} unused with ${this.disposeCalls} disposals`);
  }
}
