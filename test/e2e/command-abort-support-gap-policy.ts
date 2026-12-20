import { abortRuntime } from "./command-abort-support-state.js";
import { MOCK_POLICY_DOCUMENT } from "./command-mock-policy.js";

/** Minimal policy factory accepted by the command tool. */
export const POLICY_MOCK = {
  fromJSON: (): ((Record<string, never>)) => ({}),
  preset: (): (({ toJSON: () => ((unknown)) })) => ({
    toJSON: (): ((unknown)) => abortRuntime().abortState.invalidPolicy ? {} : MOCK_POLICY_DOCUMENT,
  }),
};

/** Mock capability error for the fallback path. */
export class CapabilityGapError extends Error {}
