import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Run as DdRun } from '@/tools/filesystem/create/dd/run.js';
import type { RunState as DdRunState } from '@/tools/filesystem/create/dd/run-state.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '@/core/fs/output/safe-output-writer-factory.js';

/**
 * Finishes dd transfers by streaming chunks or writing seeked output files.
 */
export class DdOutputWriter {
  private readonly factory: SafeOutputWriterFactory = new SafeOutputWriterFactory();

  private readonly minimumSeekBytes: number = CollectionSizes.empty;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  /**
   * Handles the finish file operation.
   *
   * @param ctx The ctx input.
   * @param outputPath The output path input.
   * @param state The state input.
   * @returns The resulting value.
   */
  public async finishFile(
    ctx: Ro<RunContext>,
    outputPath: string,
    state: Ro<DdRunState>,
  ): Promise<DdRun> {
    const chunks: Buffer[] = [...state.copied.chunks];
    await this.writeOutput(
      ctx,
      outputPath,
      chunks,
      state.budget.seekBytes,
    );
    return {
      block: state.block,
      budget: state.budget,
      chunks,
      copied: state.copied.copied,
      outputPath,
    };
  }

  /**
   * Handles the finish stream operation.
   *
   * @param state The state input.
   * @returns The resulting value.
   */
  public finishStream(state: Ro<DdRunState>): DdRun {
    const chunks: Buffer[] = [...state.copied.chunks];
    if (state.budget.seekBytes > this.minimumSeekBytes) {
      chunks.unshift(Buffer.alloc(state.budget.seekBytes));
    }
    return {
      block: state.block,
      budget: state.budget,
      chunks,
      copied: state.copied.copied,
    };
  }

  /**
   * Writes the output.
   *
   * @param ctx The ctx input.
   * @param outputPath The output path input.
   * @param chunks The chunks input.
   * @param seekBytes The seek bytes input.
   */
  private async writeOutput(
    ctx: Ro<RunContext>,
    outputPath: string,
    chunks: readonly Buf[],
    seekBytes: number,
  ): Promise<void> {
    this.signalChecker.check(ctx.signal);
    const writer: OutputWriter = this.factory.create(ctx.runtime);
    const data: Buffer = Buffer.concat(chunks);
    const payload: Buffer = data.length > CollectionSizes.empty
      ? Buffer.concat([Buffer.alloc(seekBytes), data])
      : data;
    await writer.write(
      outputPath,
      payload,
      { signal: ctx.signal },
    );
  }
}
