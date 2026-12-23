import type { DeepReadonly } from '../../src/core/readonly.js';

/** One capability gap reported by the mocked procage API. */
export interface CapabilityGap {
  construct: string;
  kind: string;
}

/** Capability gap error with its reported constructs. */
export class CapabilityGapError extends Error {
  public readonly gaps: DeepReadonly<CapabilityGap[]>;

  /**
   * Stores the message and gaps.
   *
   * @param message - Gap summary.
   * @param gaps - Reported constructs.
   */
  public constructor(message?: string, gaps: DeepReadonly<CapabilityGap[]> = []) {
    super(message);
    this.name = 'CapabilityGapError';
    this.gaps = gaps;
  }
}
