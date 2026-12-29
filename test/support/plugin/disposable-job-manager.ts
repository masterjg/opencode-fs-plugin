import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Job manager double recording disposal and optionally failing on it. */
export class DisposableJobManager implements JobManager {
  public disposeCalls: number = ZERO;

  private readonly failureMessage: string | undefined = NO_VALUE;

  public constructor(failure?: Ro<Error>) {
    this.failureMessage = typeof failure === 'undefined' ? NO_VALUE : failure.message;
  }

  public cancel(): JobStatus {
    return this.unused('cancel');
  }

  public async dispose(): Promise<void> {
    this.disposeCalls += ONE;
    await Promise.resolve();
    if (typeof this.failureMessage !== 'undefined') {
      throw new Error(this.failureMessage);
    }
  }

  public list(): JobStatus[] {
    return this.unused('list');
  }

  public async start(): Promise<JobStatus> {
    await Promise.resolve();
    return this.unused('start');
  }

  public status(): JobStatus {
    return this.unused('status');
  }

  public async wait(): Promise<JobWait> {
    await Promise.resolve();
    return this.unused('wait');
  }

  private unused(name: string): never {
    throw new Error(`job manager ${name} unused with ${this.disposeCalls} disposals`);
  }
}
