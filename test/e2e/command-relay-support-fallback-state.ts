import type { DeepReadonly } from '../../src/core/readonly.js';
import { ZERO } from '../../src/core/numbers.js';

/** Options passed to the mocked procage cage. */
export type CageCall = Record<string, unknown>;

/** Policy document shape the command tool passes to the mocked procage API. */
export interface FallbackPolicyDocument {
  ipc?: Readonly<Record<string, readonly unknown[]>>;
  net?: unknown;
}

interface MockState {
  calls: DeepReadonly<CageCall>[];
  closed: number;
  docs: DeepReadonly<FallbackPolicyDocument>[];
  proxyHosts: DeepReadonly<string[]>[];
  spawns: number;
}

/** Per-test procage mock state for the proxy fallback case. */
export const state: MockState = {
  ...{ calls: [], closed: ZERO },
  ...{ docs: [], proxyHosts: [] },
  ...{ spawns: ZERO },
};
