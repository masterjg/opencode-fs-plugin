import type { Buf } from '@/core/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Input as PipeInput } from '@/tools/system/pipe/input.js';
import type { PipelineState } from '@/tools/system/pipe/pipeline-state.js';
import { OutputWriter as PipeOutputWriter } from '@/tools/system/pipe/output-writer.js';
import { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequentialPipeStagesRunner } from '@/tools/system/pipe/sequential-pipe-stages-runner.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Runs pipe stages, optional output file tee, and result formatting.
 */
export class Handler implements ToolHandler<PipeInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly stageRunner: SequentialPipeStagesRunner;

  private readonly writer: PipeOutputWriter = new PipeOutputWriter();

  /**
   * Creates the handler instance.
   *
   * @param catalog The catalog input.
   */
  public constructor(catalog: PipeToolRegistry = new PipeToolRegistry()) {
    this.stageRunner = new SequentialPipeStagesRunner(catalog);
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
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
