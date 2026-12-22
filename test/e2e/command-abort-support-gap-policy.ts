import { abortRuntime } from "./command-abort-support-state.js";
import { MOCK_POLICY_DOCUMENT } from "./command-mock-policy.js";

/** Minimal policy factory accepted by the command tool. */
export const POLICY_MOCK = {
  fromJSON: (): ((Record<string, unknown>)) => ({ withProxy: (): Record<string, never> => ({}) }),
  preset: (): (({ toJSON: () => ((unknown)) })) => ({
    toJSON: (): ((unknown)) => abortRuntime().abortState.invalidPolicy ? {} : MOCK_POLICY_DOCUMENT,
  }),
};

export { CapabilityGapError } from "./command-mock-gap.js";
