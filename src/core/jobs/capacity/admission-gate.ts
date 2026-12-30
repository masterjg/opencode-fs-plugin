import { NO_VALUE } from '@/core/no-value.js';

/**
 * Serializes background job admission work without overlapping capacity checks.
 */
export class AdmissionGate {
  private pending: Promise<void> = Promise.resolve();

  /**
   * Runs the configured value.
   *
   * @param task The task input.
   * @returns The resulting value.
   */
  public async run<T>(task: () => Promise<T>): Promise<T> {
    const gate: PromiseWithResolvers<undefined> = Promise.withResolvers<undefined>();
    const previous: Promise<void> = this.pending;
    this.pending = gate.promise;
    await previous;
    try {
      return await task();
    } finally {
      gate.resolve(NO_VALUE);
    }
  }
}
