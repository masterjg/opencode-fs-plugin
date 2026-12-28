import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds one access rule for every target path to a policy document. */
export interface ProcageRulesAdding {
  readonly add: (
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    targets: readonly string[],
  ) => void;
}
