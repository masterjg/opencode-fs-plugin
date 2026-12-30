import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { NodeBufferGuard } from '@/core/readonly/node-buffer-guard.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';

/**
 * Builds safe output writers from runtime and error-normalizer services.
 */
export class SafeOutputWriterFactory {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  /**
   * Builds the data writer chain for one output writer.
   *
   * @param chunks The chunks input.
   * @param signalChecker The signal checker input.
   * @returns The resulting value.
   */
  private static dataWriter(chunks: Ro<ChunkWriter>, signalChecker: Ro<AbortSignalChecking>): BufferOrStreamDataWriter {
    const completeWriter = new RecursiveCompleteBufferWriter({
      chunks,
      signalChecker,
    });
    return new BufferOrStreamDataWriter({
      bufferGuard: new NodeBufferGuard(),
      writer: completeWriter,
    });
  }

  /**
   * Builds the runtime-backed output file opener.
   *
   * @param calls The calls input.
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private static opener(calls: Ro<FsCallRunner>, runtime: Ro<Runtime>): RuntimeOutputFileOpener {
    return new RuntimeOutputFileOpener({
      calls,
      runtime,
    });
  }

  /**
   * Creates a safe output writer bound to the supplied runtime.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  public create(runtime: Ro<Runtime>): OutputWriter {
    const errors = new ErrnoErrorNormalizer();
    const calls: FsCallRunner = new ErrorMappingFsCallRunner(errors);
    const chunks: ChunkWriter = new ShortWriteDetectingChunkWriter({ calls });
    const signalChecker: AbortSignalChecking = new FsAbortSignalChecker();
    return new SafeOutputWriter({
      abortChecker: signalChecker,
      boundaryResolver: this.boundaryResolver,
      dataWriter: SafeOutputWriterFactory.dataWriter(chunks, signalChecker),
      errors,
      opener: SafeOutputWriterFactory.opener(calls, runtime),
    });
  }
}
