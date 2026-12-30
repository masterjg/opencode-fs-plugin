import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Adds command or external roots to a policy document.
 */
export interface RootsAdding {
  readonly add: (
    doc: Ro<ProcagePolicyDocument>,
    roots: readonly string[],
  ) => ProcagePolicyDocument;
}
