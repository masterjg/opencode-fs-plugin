import type { Buf } from '@/core/support/readonly/buf.js';
import type { PipelineState } from '@/tools/pipe/pipeline-state.js';
import type { PipeStageInput } from '@/tools/pipe/pipe-stage-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs ordered pipe stages sequentially, threading the previous buffer. */
export interface PipeStageRunner {
  readonly run: (
    ctx: Ro<RunContext>,
    stages: readonly Ro<PipeStageInput>[],
    data: Buf | undefined,
  ) => Promise<PipelineState>;
}
