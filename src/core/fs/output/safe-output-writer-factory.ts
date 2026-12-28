import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import { NodeBufferGuard } from '@/core/support/readonly/node-buffer-guard.js';
import type { OutputFileOpener } from '@/core/fs/output/output-file-opener.js';
import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { OutputWriterFactory } from './output-writer-factory.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';
import type { StreamDataWriter } from '@/core/fs/output/stream-data-writer.js';

/** Builds safe output writers from runtime and error-normalizer services. */
export class SafeOutputWriterFactory implements OutputWriterFactory {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  /** Builds the data writer chain for one output writer. */
  private static dataWriter(chunks: Ro<ChunkWriter>, signalChecker: Ro<AbortSignalChecking>): StreamDataWriter {
    const completeWriter = new RecursiveCompleteBufferWriter({
      chunks,
      signalChecker,
    });
    return new BufferOrStreamDataWriter({
      bufferGuard: new NodeBufferGuard(),
      writer: completeWriter,
    });
  }

  /** Builds the runtime-backed output file opener. */
  private static opener(calls: Ro<FsCallRunner>, runtime: Ro<Runtime>): OutputFileOpener {
    return new RuntimeOutputFileOpener({
      calls,
      runtime,
    });
  }

  /** Creates a safe output writer bound to the supplied runtime. */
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
