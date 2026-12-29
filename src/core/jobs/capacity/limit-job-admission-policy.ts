import { FsError } from '../../support/errors/fs-error.js';

/** Enforces a fixed limit on concurrently running background jobs. */
export class LimitJobAdmissionPolicy {
  private readonly limit: number;

  public constructor(limit: number) {
    this.limit = limit;
  }

  public assertCapacity(runningCount: number): void {
    if (runningCount >= this.limit) {
      throw new FsError(
        `background job limit reached (${String(this.limit)} running).`,
        'busy',
      );
    }
  }
}
