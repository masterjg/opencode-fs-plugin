import type { PolicyRule } from './policy-rule.js';
import type { Ro } from '@/core/support/readonly/ro.js';

interface MutablePolicyRules {
  readonly push: (rule: Ro<PolicyRule>) => number;
  readonly some: (predicate: (rule: Ro<PolicyRule>) => boolean) => boolean;
}

/** Procage policy document modified by the command sandbox builder. */
export interface PolicyDocument {
  [key: string]: unknown;
  readonly fs: PolicyRule[] & MutablePolicyRules;
  readonly ipc: Readonly<Record<string, unknown>>;
  readonly net: string;
  readonly waive?: readonly string[];
}
