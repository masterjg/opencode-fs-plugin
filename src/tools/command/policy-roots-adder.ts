import type { PolicyDocument } from './policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds command or external roots to a policy document. */
export interface PolicyRootsAdder {
  readonly add: (doc: Ro<PolicyDocument>, roots: readonly string[]) => void;
}
