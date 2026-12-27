import type { ChmodInput } from './chmod-input.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Applies one chmod mode change to a resolved target. */
export interface ChmodApplier {
  readonly apply: (
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
    target: Ro<ResolvedTarget>,
    referenceMode: number | undefined,
  ) => Promise<boolean>;
}
