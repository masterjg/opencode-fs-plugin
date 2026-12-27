import type { MvInput } from './mv-input.js';
import type { MvJob } from './mv-job.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Moves all planned mv jobs and returns moved source requests. */
export interface MvMover {
  readonly moveAll: (
    ctx: Ro<RunContext>,
    jobs: readonly Ro<MvJob>[],
    input: Ro<MvInput>,
  ) => Promise<string[]>;
}
