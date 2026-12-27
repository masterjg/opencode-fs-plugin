import type { MvInput } from './mv-input.js';
import type { MvJob } from './mv-job.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Moves one job that failed with cross-device rename. */
export interface CrossDeviceFallback {
  readonly move: (
    ctx: Ro<RunContext>,
    job: Ro<MvJob>,
    input: Ro<MvInput>,
  ) => Promise<void>;
}
