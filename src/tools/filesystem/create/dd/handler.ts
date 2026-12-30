import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { DdBlocks as CopyDdBlocks } from '@/tools/filesystem/create/dd/copy/dd-blocks.js';
import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import type { Run as DdRun } from '@/tools/filesystem/create/dd/run.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const EMPTY_OUTPUT_LENGTH = 0;

/**
 * Executes dd requests by copying blocks and formatting results.
 */
export class Handler implements ToolHandler<DdInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Executes one dd request and returns stdout or a transfer summary.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const copier: CopyDdBlocks = new CopyDdBlocks();
    const run: DdRun = await copier.run(
      ctx,
      input,
      io,
    );
    const records: number = Math.ceil(run.copied / run.block);
    return this.buildResult(
      run,
      input,
      records,
    );
  }

  /**
   * Builds the result.
   *
   * @param run The run input.
   * @param input The input argument.
   * @param records The records input.
   * @returns The resulting value.
   */
  private buildResult(run: Ro<DdRun>, input: Ro<DdInput>, records: number): ToolResult {
    const metadata: {
      blockSize: number;
      bytes: number;
      records: number;
    } = {
      blockSize: run.block,
      bytes: run.copied,
      records,
    };
    if (input.status ?? false) {
      const summary: string = `${String(records)}+0 records in\n`
        + `${String(records)}+0 records out\n`
        + `${String(run.copied)} bytes copied\n`;
      return this.results.text(summary, metadata);
    }
    const stdout: Buffer = typeof run.outputPath === 'undefined'
      ? Buffer.concat(run.chunks)
      : Buffer.alloc(EMPTY_OUTPUT_LENGTH);
    return this.results.binary(stdout, metadata);
  }
}
