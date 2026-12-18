import { abortRuntime } from "./command-abort-support-state.js";
import { namedKey165 } from "../named-keys.js";

/** The policy document the mocked preset hands out. */
interface AbortPolicyDocument {
  fs: never[];
  ipc: { [namedKey165]: never[] };
  net: string;
}

const POLICY_DOCUMENT: AbortPolicyDocument = { fs: [], ipc: { [namedKey165]: [] }, net: "none" };

/** Minimal policy factory accepted by the command tool. */
export const POLICY_MOCK = {
  fromJSON: (): ((Record<string, never>)) => ({}),
  preset: (): (({ toJSON: () => ((unknown)) })) => ({
    toJSON: (): ((unknown)) => abortRuntime().abortState.invalidPolicy ? {} : POLICY_DOCUMENT,
  }),
};

/** Mock capability error for the fallback path. */
export class CapabilityGapError extends Error {}
