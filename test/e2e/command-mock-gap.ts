import type { DeepReadonly } from '../../src/core/readonly.js';

/** One capability gap reported by the mocked procage API. */
export interface CapabilityGap {
  construct: string;
  kind: string;
}

/** Capability gap error with its reported constructs. */
export class CapabilityGapError extends Error {
  public readonly gaps: DeepReadonly<CapabilityGap[]> = [];

  /** Stores the message and gaps. */
  public constructor(message?: string, gaps: DeepReadonly<CapabilityGap[]> = []) {
    super(message);
    this.name = 'CapabilityGapError';
    Object.assign(this, { gaps });
  }
}

/** Builds the net-proxy capability gap error used by the mock cages. */
export const proxyGapError = function proxyGapError(
  message: string = 'capability gaps: net-proxy unsupported',
): CapabilityGapError {
  return new CapabilityGapError(message, [
    { construct: 'net-proxy', kind: 'unsupported' },
  ]);
};
