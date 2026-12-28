import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds one deduplicated filesystem access rule to a policy document. */
export interface ProcageRuleAdding {
  readonly add: (
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    target: string,
  ) => void;
}
