import type { PolicyDocument } from './policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds one access rule for every target path to a policy document. */
export interface RulesAdder {
  readonly add: (
    doc: Ro<PolicyDocument>,
    access: string,
    targets: readonly string[],
  ) => void;
}
