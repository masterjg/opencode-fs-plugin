import type { ProcagePolicyDocument } from './document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds command or external roots to a policy document. */
export interface ProcagePolicyRootsAdding {
  readonly add: (
    doc: Ro<ProcagePolicyDocument>,
    roots: readonly string[],
  ) => ProcagePolicyDocument;
}
