import { MOCK_POLICY_DOCUMENT, type MockPolicyDocument } from './command-mock-policy.js';

export { CapabilityGapError } from './command-mock-gap.js';

/** Minimal policy factory accepted by the command tool. */
export const POLICY_MOCK = {
  fromJSON: (): Record<string, unknown> => ({ withProxy: (): Record<string, never> => ({}) }),
  preset: (): { toJSON: () => MockPolicyDocument } => ({
    toJSON: (): MockPolicyDocument => MOCK_POLICY_DOCUMENT,
  }),
};
