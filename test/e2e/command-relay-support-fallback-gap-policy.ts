import { type FallbackPolicyDocument, state } from "./command-relay-support-fallback-state.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { namedKey165 } from "../named-keys.js";

/** Mock capability error carrying the reported gaps. */
export class CapabilityGapError extends Error {
  public readonly gaps: ((DeepReadonly<{ construct: ((string)); kind: ((string)) }[]>));

  /**
   * Stores the message and gaps.
   *
   * @param message - Error message.
   * @param gaps - Reported capability gaps.
   */
  public constructor(message: string, gaps: DeepReadonly<{ construct: ((string)); kind: ((string)) }[]>) {
    super(message);
    this.name = "CapabilityGapError";
    this.gaps = gaps;
  }
}

/** Mock policy factory that records documents handed to fromJSON. */
export const POLICY_MOCK = {
  fromJSON: ((document: DeepReadonly<FallbackPolicyDocument>): Record<string, never> => {
    state.docs.push(document);
    return {};
  }),
  preset: ((): { toJSON: ((() => { fs: ((never[])); ipc: (({ [namedKey165]: ((never[])) })); net: ((string)) })) } => ({
    toJSON: ((): { fs: ((never[])); ipc: (({ [namedKey165]: ((never[])) })); net: ((string)) } => ({
      fs: ([]),
      ipc: ({ [namedKey165]: ([]) }),
      net: ("none"),
    })),
  })),
};
