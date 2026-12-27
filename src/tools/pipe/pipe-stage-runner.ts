import type { Buf } from '@/core/support/readonly/buf.js';
import type { PipelineState } from '@/tools/pipe/pipeline-state.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StageInput } from '@/tools/pipe/stage-input.js';

/** Runs ordered pipe stages sequentially, threading the previous buffer. */
export interface PipeStageRunner {
  readonly run: (
    ctx: Ro<RunContext>,
    stages: readonly Ro<StageInput>[],
    data: Buf | undefined,
  ) => Promise<PipelineState>;
}
