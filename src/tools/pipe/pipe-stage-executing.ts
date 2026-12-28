import type { Buf } from '@/core/support/readonly/buf.js';
import type { PipeStageInput } from '@/tools/pipe/pipe-stage-input.js';
import type { PipeStageOutcome } from '@/tools/pipe/pipe-stage-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Executes one pipe stage against the preceding stage buffer. */
export interface PipeStageExecuting {
  readonly execute: (
    ctx: Ro<RunContext>,
    stage: Ro<PipeStageInput>,
    data: Buf | undefined,
  ) => Promise<PipeStageOutcome>;
}
