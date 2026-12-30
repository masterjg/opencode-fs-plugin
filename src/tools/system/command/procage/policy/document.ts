import type { Rule as ProcagePolicyRule } from '@/tools/system/command/procage/policy/rule.js';

/**
 * Procage policy document evaluated by the command sandbox builder.
 */
export interface Document {
  readonly fs: readonly ProcagePolicyRule[];
  readonly ipc: Readonly<Record<string, readonly string[]>>;
  readonly net: string;
  readonly waive?: readonly string[];
}
