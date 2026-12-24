import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import type { namedKey165 } from '../named-keys.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One filesystem rule of the policy document. */
export interface PolicyRule {
  readonly access: string;
  readonly target: { readonly subpath: string };
}

/** The policy document the mocked preset hands out. */
export interface MockPolicy {
  readonly fs: readonly PolicyRule[];
  readonly ipc: { readonly [namedKey165]: readonly unknown[] };
  readonly net: string;
}

/** Proxy state the procage mock records for the running case. */
export interface MockState {
  closed: number;
  decision?: boolean;
  options?: DeepReadonly<Record<string, unknown>>;
  policy?: MockPolicy;
  proxyHosts?: readonly string[];
  spawnEnv: DeepReadonly<Record<string, string>> | undefined;
}

/** Builds a fresh proxy mock state. */
const freshState = (): MockState => ({ closed: mv('magic0'), spawnEnv: NO_VALUE });

let current: MockState = freshState();

/** Resets the proxy mock state between sequential cases. */
export const resetRelayState = (): void => {
  current = freshState();
};

/** Returns the proxy state of the running case. */
export const relayState = (): MockState => current;
