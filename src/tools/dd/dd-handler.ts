import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CopyDdBlocks } from './copy-dd-blocks.js';
import type { DdBlockCopier } from './dd-block-copier.js';
import type { DdInput } from './dd-input.js';
import type { DdRun } from './dd-run.js';
import type { IO } from '@/core/contracts/io.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes dd requests by copying blocks and formatting results. */
export class DdHandler implements ToolHandler<DdInput> {
  private readonly copier: DdBlockCopier = new CopyDdBlocks();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly zero: number = ZERO;

  /** Executes one dd request and returns stdout or a transfer summary. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const run: DdRun = await this.copier.run(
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
      : Buffer.alloc(this.zero);
    return this.results.binary(stdout, metadata);
  }
}
