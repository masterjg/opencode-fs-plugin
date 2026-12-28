import type { ProcagePolicyRule } from './procage-policy-rule.js';

/** Procage policy document evaluated by the command sandbox builder. */
export interface ProcagePolicyDocument {
  readonly fs: readonly ProcagePolicyRule[];
  readonly ipc: Readonly<Record<string, unknown>>;
  readonly net: string;
  readonly waive?: readonly string[];
}
