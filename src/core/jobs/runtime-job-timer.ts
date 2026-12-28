import type { JobTimer } from './job-timer.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/** Runtime-backed timer registry keyed by job id. */
export class RuntimeJobTimer extends RuntimeService implements JobTimer {
  private readonly timers: Map<string, NodeJS.Timeout> = new Map<string, NodeJS.Timeout>();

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
