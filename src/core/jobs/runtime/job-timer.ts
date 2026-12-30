
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * Runtime-backed timer registry keyed by job id.
 */
export class JobTimer extends RuntimeService {
  private readonly timers: Map<string, NodeJS.Timeout> = new Map<string, NodeJS.Timeout>();

  /**
   * Handles the cancel operation.
   *
   * @param jobId The job id input.
   */
  public cancel(jobId: string): void {
    const timer: NodeJS.Timeout | undefined = this.timers.get(jobId);
    if (typeof timer === 'undefined') {
      return;
    }
    this.runtime.clearTimeout(timer);
    this.timers.delete(jobId);
  }

  /**
   * Handles the schedule operation.
   *
   * @param jobId The job id input.
   * @param delayMs The delay ms input.
   * @param callback The callback input.
   */
  public schedule(jobId: string, delayMs: number, callback: () => void): void {
    this.cancel(jobId);
    const timer: NodeJS.Timeout = this.runtime.setTimeout((): void => {
      this.timers.delete(jobId);
      callback();
    }, delayMs);
    this.timers.set(jobId, timer);
  }
}
