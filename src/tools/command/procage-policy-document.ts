import type { ProcagePolicyRule } from './procage-policy-rule.js';
import type { Ro } from '@/core/support/readonly/ro.js';

interface MutablePolicyRules {
  readonly push: (rule: Ro<ProcagePolicyRule>) => number;
  readonly some: (predicate: (rule: Ro<ProcagePolicyRule>) => boolean) => boolean;
}

/** Procage policy document modified by the command sandbox builder. */
export interface ProcagePolicyDocument {
  [key: string]: unknown;
  readonly fs: ProcagePolicyRule[] & MutablePolicyRules;
  readonly ipc: Readonly<Record<string, unknown>>;
  readonly net: string;
  readonly waive?: readonly string[];
}
