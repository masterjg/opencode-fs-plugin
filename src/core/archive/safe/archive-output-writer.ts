
import type { Buf } from '@/core/readonly/buf.js';
import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NodeBufferGuard } from '@/core/readonly/node-buffer-guard.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';

const DEFAULT_ARCHIVE_OUTPUT_MODE = 0o666;

/**
 * Safe archive output writer backed by core no-follow output services.
 */
export class ArchiveOutputWriter {
  private readonly defaultMode: number = DEFAULT_ARCHIVE_OUTPUT_MODE;

  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  /**
   * Writes the configured value.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param data The data input.
   */
  public async write(ctx: Ro<RunContext>, full: string, data: Buf): Promise<void> {
    const writer: OutputWriter = this.createWriter(ctx.runtime);
    await writer.write(full, data, {
      mode: this.defaultMode,
      signal: ctx.signal,
    });
  }

  /**
   * Writes the with mode.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param data The data input.
   * @param mode The mode input.
   */
  public async writeWithMode(
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
    mode: number,
  ): Promise<void> {
    const writer: OutputWriter = this.createWriter(ctx.runtime);
    const permissions: number = new PosixFileModeCodec(ctx.runtime).safeMode(mode);
    await writer.write(full, data, {
      finalMode: permissions,
      mode: permissions,
      signal: ctx.signal,
    });
  }

  /**
   * Creates the writer.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private createWriter(runtime: Ro<Runtime>): OutputWriter {
    const calls = new ErrorMappingFsCallRunner(this.errors);
    const signalChecker = new FsAbortSignalChecker();
    const chunks = new ShortWriteDetectingChunkWriter({ calls });
    const completeWriter = new RecursiveCompleteBufferWriter({
      chunks,
      signalChecker,
    });
    return new SafeOutputWriter({
      abortChecker: signalChecker,
      boundaryResolver: new ParentDirectoryBoundaryResolver(),
      dataWriter: new BufferOrStreamDataWriter({
        bufferGuard: new NodeBufferGuard(),
        writer: completeWriter,
      }),
      errors: this.errors,
      opener: new RuntimeOutputFileOpener({
        calls,
        runtime,
      }),
    });
  }
}
