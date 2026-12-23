import { type FallbackPolicyDocument, state } from './command-relay-support-fallback-state.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { namedKey165 } from '../named-keys.js';

export { CapabilityGapError } from './command-mock-gap.js';

/** Mock policy factory that records documents handed to fromJSON. */
export const POLICY_MOCK = {
  fromJSON: (document: DeepReadonly<FallbackPolicyDocument>): Record<string, unknown> => {
    state.docs.push(document);
    return {
      withProxy: (hosts: readonly string[]): Record<string, never> => {
        state.proxyHosts.push(hosts);
        return {};
      },
    };
  },
  preset: (): {
    toJSON: () => {
      fs: never[];
      ipc: { [namedKey165]: never[] };
      net: string;
    };
  } => ({
    toJSON: (): {
      fs: never[];
      ipc: { [namedKey165]: never[] };
      net: string;
    } => ({
      fs: [],
      ipc: { [namedKey165]: [] },
      net: 'none',
    }),
  }),
};
