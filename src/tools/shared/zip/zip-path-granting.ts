import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Asserts the permission entry for one ZIP path target. */
export interface ZipPathGranting {
  readonly grant: (
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
  ) => Promise<void>;
}
