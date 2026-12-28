import type { Buf } from '@/core/support/readonly/buf.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import type { PipelineState } from '@/tools/pipe/pipeline-state.js';
import type { PipeStageExecuting } from '@/tools/pipe/pipe-stage-executing.js';
import { PipeStageExecutor } from '@/tools/pipe/pipe-stage-executor.js';
import type { PipeStageInput } from '@/tools/pipe/pipe-stage-input.js';
import type { PipeStageOutcome } from '@/tools/pipe/pipe-stage-outcome.js';
import type { PipeStageRunner } from '@/tools/pipe/pipe-stage-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Runs all pipe stages in order, accumulating summaries. */
export class SequentialPipeStagesRunner implements PipeStageRunner {
  private readonly executor: PipeStageExecuting;

  private readonly zero: number = ZERO;

  public constructor(catalog: Ro<PipeCatalog>) {
    this.executor = new PipeStageExecutor(catalog);
  }

  public async run(
    ctx: Ro<RunContext>,
    stages: readonly Ro<PipeStageInput>[],
    data: Buf | undefined,
  ): Promise<PipelineState> {
    const state: PipelineState = {
      data,
      stages: [],
    };
    return await this.runFrom(
      ctx,
      stages,
      state,
      this.zero,
    );
  }

  private async runFrom(
    ctx: Ro<RunContext>,
    stages: readonly Ro<PipeStageInput>[],
    state: Ro<PipelineState>,
    index: number,
  ): Promise<PipelineState> {
    const stage: Ro<PipeStageInput> | undefined = stages[index];
    if (typeof stage === 'undefined') {
      return state;
    }
    const outcome: PipeStageOutcome = await this.executor.execute(
      ctx,
      stage,
      state.data,
    );
    return await this.runFrom(
      ctx,
      stages,
      {
        data: outcome.stdout,
        stages: [...state.stages, outcome.summary],
      },
      index + ONE,
    );
  }
}
