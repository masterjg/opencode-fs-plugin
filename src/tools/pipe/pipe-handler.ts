import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import type { PipeFinalWriter } from '@/tools/pipe/pipe-final-writer.js';
import type { PipeInput } from '@/tools/pipe/pipe-input.js';
import type { PipelineState } from '@/tools/pipe/pipeline-state.js';
import { PipeOutputWriter } from '@/tools/pipe/pipe-output-writer.js';
import type { PipeStageRunner } from '@/tools/pipe/pipe-stage-runner.js';
import { PipeToolRegistry } from '@/tools/pipe/pipe-tool-registry.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPipeStagesRunner } from '@/tools/pipe/sequential-pipe-stages-runner.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Runs pipe stages, optional output file tee, and result formatting. */
export class PipeHandler implements ToolHandler<PipeInput> {
  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly stageRunner: PipeStageRunner;

  private readonly writer: PipeFinalWriter = new PipeOutputWriter();

  public constructor(catalog: Ro<PipeCatalog> = new PipeToolRegistry()) {
    this.stageRunner = new SequentialPipeStagesRunner(catalog);
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<PipeInput>): Promise<ToolResult> {
    const initialData: Buf | undefined = typeof input.input === 'undefined'
      ? NO_VALUE
      : Buffer.from(input.input, 'utf8');
    const state: PipelineState = await this.stageRunner.run(
      ctx,
      input.stages,
      initialData,
    );
    const stdout: Buffer | undefined = state.data;
    if (typeof stdout === 'undefined') {
      throw new FsError('Pipe produced no output.', 'io');
    }
    if (typeof input.output !== 'undefined') {
      await this.writer.write(
        ctx,
        input.output,
        stdout,
        input.append ?? false,
      );
    }
    return this.results.text(stdout.toString('utf8'), {
      output: input.output ?? null,
      stages: [...state.stages],
    });
  }
}
