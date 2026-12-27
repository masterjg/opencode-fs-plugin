import type { PolicyDocument } from './policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds one deduplicated filesystem access rule to a policy document. */
export interface RuleAdder {
  readonly add: (
    doc: Ro<PolicyDocument>,
    access: string,
    target: string,
  ) => void;
}
