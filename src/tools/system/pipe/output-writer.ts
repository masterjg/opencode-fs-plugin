import type { Buf } from '@/core/readonly/buf.js';
import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NodeBufferGuard } from '@/core/readonly/node-buffer-guard.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';

const DEFAULT_PIPE_OUTPUT_MODE = 0o666;

/**
 * Writes pipe output files using safe no-follow output services.
 */
export class OutputWriter {
  private readonly errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();

  /**
   * Writes the configured value.
   *
   * @param ctx The ctx input.
   * @param output The output input.
   * @param stdout The stdout input.
   * @param append The append input.
   */
  public async write(
    ctx: Ro<RunContext>,
    output: string,
    stdout: Buf,
    append: boolean,
  ): Promise<void> {
    const writer: SafeOutputWriter = this.writerFor(ctx.runtime);
    const target: ResolvedTarget = await writer.resolve(ctx.sandbox, output);
    await ctx.permission.assert([{
      boundary: writer.boundary(target.full),
      target,
    }]);
    await writer.write(
      target.full,
      stdout,
      {
        append,
        mode: DEFAULT_PIPE_OUTPUT_MODE,
        signal: ctx.signal,
      },
    );
  }

  /**
   * Handles the writer for operation.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private writerFor(runtime: Ro<Runtime>): SafeOutputWriter {
    const errors: ErrnoErrorNormalizer = this.errors;
    const calls: ErrorMappingFsCallRunner = new ErrorMappingFsCallRunner(errors);
    const chunks: ShortWriteDetectingChunkWriter = new ShortWriteDetectingChunkWriter({ calls });
    const signalChecker: FsAbortSignalChecker = new FsAbortSignalChecker();
    const complete: RecursiveCompleteBufferWriter = new RecursiveCompleteBufferWriter({
      chunks,
      signalChecker,
    });
    const dataWriter: BufferOrStreamDataWriter = new BufferOrStreamDataWriter({
      bufferGuard: new NodeBufferGuard(),
      writer: complete,
    });
    return new SafeOutputWriter({
      abortChecker: signalChecker,
      boundaryResolver: new ParentDirectoryBoundaryResolver(),
      dataWriter,
      errors,
      opener: new RuntimeOutputFileOpener({
        calls,
        runtime,
      }),
    });
  }
}
