import { DdData as CopyDdData } from '@/tools/filesystem/create/dd/copy/dd-data.js';
import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';
import type { Result as DdCopyResult } from '@/tools/filesystem/create/dd/copy/result.js';
import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import { DdOutputWriter } from '@/tools/filesystem/create/dd/copy/dd-output-writer.js';
import { DdPathResolver } from '@/tools/filesystem/create/dd/copy/dd-path-resolver.js';
import type { Paths as DdPaths } from '@/tools/filesystem/create/dd/paths.js';
import type { Run as DdRun } from '@/tools/filesystem/create/dd/run.js';
import type { RunState as DdRunState } from '@/tools/filesystem/create/dd/run-state.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { ParseDdCount } from '@/tools/filesystem/create/dd/parse-dd-count.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DEFAULT_BLOCK_SIZE = 512;

/**
 * Copies dd source data according to block budgets and seeks.
 */
export class DdBlocks {
  private readonly budgetCalculator: ParseDdCount = new ParseDdCount();

  private readonly data: CopyDdData = new CopyDdData();

  private readonly defaultBlockSize: number = DEFAULT_BLOCK_SIZE;

  private readonly output: DdOutputWriter = new DdOutputWriter();

  private readonly paths: DdPathResolver = new DdPathResolver();

  /**
   * Copies dd input blocks and writes or streams the result.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ): Promise<DdRun> {
    const paths: DdPaths = await this.paths.resolve(ctx, input);
    const state: DdRunState = await this.copyInput(
      ctx,
      input,
      io,
      paths.inputPath,
    );
    if (typeof paths.outputPath === 'undefined') {
      return this.output.finishStream(state);
    }
    return await this.output.finishFile(
      ctx,
      paths.outputPath,
      state,
    );
  }

  /**
   * Copies the input.
   *
   * @param ctx The ctx argument.
   * @param input The input argument.
   * @param io The io argument.
   * @param inputPath The input path argument.
   * @returns The resulting value.
   */
  private async copyInput(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
    inputPath: string | undefined,
  ): Promise<DdRunState> {
    const block: number = input.blockSize ?? this.defaultBlockSize;
    const budget: DdCopyBudget = this.budgetCalculator.budget(input, block);
    const source: AsyncIterable<Buffer> = this.sourceFor(
      ctx,
      inputPath,
      io,
      block,
    );
    const copied: DdCopyResult = await this.data.copy(
      source,
      budget,
      ctx.signal,
    );
    return {
      block,
      budget,
      copied,
    };
  }

  /**
   * Handles the source for operation.
   *
   * @param ctx The ctx input.
   * @param inputPath The input path argument.
   * @param io The io input.
   * @param block The block input.
   * @returns The resulting value.
   */
  private sourceFor(
    ctx: Ro<RunContext>,
    inputPath: string | undefined,
    io: Ro<IO>,
    block: number,
  ): AsyncIterable<Buffer> {
    if (typeof inputPath === 'undefined') {
      if (typeof io.stdin === 'undefined') {
        throw new FsError('no input file and no stdin.', 'invalid');
      }
      return io.stdin;
    }
    return this.data.fileChunks(
      ctx,
      inputPath,
      block,
    );
  }
}
