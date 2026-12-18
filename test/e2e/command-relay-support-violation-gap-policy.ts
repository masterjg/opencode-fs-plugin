import type { DeepReadonly } from "../../src/core/readonly.js";
import { namedKey165 } from "../named-keys.js";

/** Capability gap error with its reported constructs. */
export class CapabilityGapError extends Error {
  public readonly gaps: DeepReadonly<{ construct: string; kind: string }[]>;

  /**
   * Stores the message and the gaps.
   *
   * @param message - Gap summary.
   * @param gaps - Reported constructs.
   */
  public constructor(message: string, gaps: DeepReadonly<{ construct: string; kind: string }[]>) {
    super(message);
    this.gaps = gaps;
  }
}

interface ViolationPolicyDocument {
  fs: never[];
  ipc: { [namedKey165]: never[] };
  net: string;
}

const POLICY_DOCUMENT: ViolationPolicyDocument = {
  fs: [],
  ipc: { [namedKey165]: [] },
  net: "none",
};

/** Minimal policy factory accepted by the command tool. */
export const POLICY_MOCK = {
  fromJSON: (): Record<string, never> => ({}),
  preset: (): { toJSON: () => ViolationPolicyDocument } => ({
    toJSON: (): ViolationPolicyDocument => POLICY_DOCUMENT,
  }),
};
