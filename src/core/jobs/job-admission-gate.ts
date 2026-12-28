import { NO_VALUE } from '../support/absent/no-value.js';

/** Serializes background job admission work without overlapping capacity checks. */
export class JobAdmissionGate {
  private pending: Promise<void> = Promise.resolve();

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
