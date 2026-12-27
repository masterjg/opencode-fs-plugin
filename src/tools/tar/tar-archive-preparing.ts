import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import type { TarInput } from './tar-input.js';

/** Prepares tar archive resolution, compression, and exclude matching. */
export interface TarArchivePreparing {
  readonly prepare: (
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
  ) => Promise<TarArchivePlan>;
}
