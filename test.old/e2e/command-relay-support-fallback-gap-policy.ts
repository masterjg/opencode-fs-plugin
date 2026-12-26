import { type FallbackPolicyDocument, state } from './command-relay-support-fallback-state.js';
import { mockPolicyDocument, type MockPolicyDocument } from './command-mock-policy.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

export { CapabilityGapError } from './command-mock-gap.js';

const preset = (): { toJSON: () => MockPolicyDocument } => ({
  toJSON: (): MockPolicyDocument => mockPolicyDocument(),
});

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
  preset,
};
