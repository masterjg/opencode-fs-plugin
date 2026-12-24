import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import type { namedKey165 } from '../named-keys.js';

/** Options passed to the mocked procage cage. */
export type CageCall = Record<string, unknown>;

/** Policy document shape the command tool passes to the mocked procage API. */
export interface FallbackPolicyDocument {
  ipc?: { [namedKey165]?: unknown[] };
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
  ...{ calls: [], closed: mv('magic0') },
  ...{ docs: [], proxyHosts: [] },
  ...{ spawns: mv('magic0') },
};
