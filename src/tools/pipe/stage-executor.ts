import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StageInput } from '@/tools/pipe/stage-input.js';
import type { StageOutcome } from '@/tools/pipe/stage-outcome.js';

/** Executes one pipe stage against the preceding stage buffer. */
export interface StageExecutor {
  readonly execute: (
    ctx: Ro<RunContext>,
    stage: Ro<StageInput>,
    data: Buf | undefined,
  ) => Promise<StageOutcome>;
}
