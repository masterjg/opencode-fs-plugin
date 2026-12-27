import type { JobTimer } from './job-timer.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Runtime-backed timer registry keyed by job id. */
export class RuntimeJobTimer implements JobTimer {
  private readonly runtime: Ro<Runtime>;

  private readonly timers: Map<string, NodeJS.Timeout> = new Map<string, NodeJS.Timeout>();

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public cancel(jobId: string): void {
    const timer: NodeJS.Timeout | undefined = this.timers.get(jobId);
    if (typeof timer === 'undefined') {
      return;
    }
    this.runtime.clearTimeout(timer);
    this.timers.delete(jobId);
  }

  public schedule(jobId: string, delayMs: number, callback: () => void): void {
    this.cancel(jobId);
    const timer: NodeJS.Timeout = this.runtime.setTimeout((): void => {
      this.timers.delete(jobId);
      callback();
    }, delayMs);
    this.timers.set(jobId, timer);
  }
}
