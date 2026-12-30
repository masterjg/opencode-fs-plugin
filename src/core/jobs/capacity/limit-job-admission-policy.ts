import { FsError } from '@/core/errors/fs-error.js';

/**
 * Enforces a fixed limit on concurrently running background jobs.
 */
export class LimitJobAdmissionPolicy {
  private readonly limit: number;

  /**
   * Creates the limit job admission policy instance.
   *
   * @param limit The limit input.
   */
  public constructor(limit: number) {
    this.limit = limit;
  }

  /**
   * Asserts the capacity.
   *
   * @param runningCount The running count input.
   */
  public assertCapacity(runningCount: number): void {
    if (runningCount >= this.limit) {
      throw new FsError(
        `background job limit reached (${String(this.limit)} running).`,
        'busy',
      );
    }
  }
}
