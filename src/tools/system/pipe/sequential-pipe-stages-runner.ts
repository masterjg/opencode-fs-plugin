import type { Buf } from '@/core/readonly/buf.js';
import type { PipelineState } from '@/tools/system/pipe/pipeline-state.js';
import { Executor as PipeStageExecutor } from '@/tools/system/pipe/stage/executor.js';
import type { Input as PipeStageInput } from '@/tools/system/pipe/stage/input.js';
import type { Outcome as PipeStageOutcome } from '@/tools/system/pipe/stage/outcome.js';
import type { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Runs all pipe stages in order, accumulating summaries.
 */
export class SequentialPipeStagesRunner {
  private readonly executor: PipeStageExecutor;

  /**
   * Creates the sequential pipe stages runner instance.
   *
   * @param catalog The catalog input.
   */
  public constructor(catalog: PipeToolRegistry) {
    this.executor = new PipeStageExecutor(catalog);
  }

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param stages The stages input.
   * @param data The data input.
   * @returns The resulting value.
   */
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
      SequenceIndexes.first,
    );
  }

  /**
   * Runs the from.
   *
   * @param ctx The ctx input.
   * @param stages The stages input.
   * @param state The state input.
   * @param index The index input.
   * @returns The resulting value.
   */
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
      index + SequenceIndexes.next,
    );
  }
}
