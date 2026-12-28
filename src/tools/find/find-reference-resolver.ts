import type { FindInput } from './find-input.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves file- and identity-based find references into compiled patterns. */
export interface FindReferenceResolver {
  readonly resolve: (
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    patterns: Ro<FindPatterns>,
  ) => Promise<FindPatterns>;
}
