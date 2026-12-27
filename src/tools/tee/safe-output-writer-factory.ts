import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NodeBufferGuard } from '@/core/support/readonly/node-buffer-guard.js';
import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { OutputWriterFactory } from './output-writer-factory.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';

/** Builds safe output writers from runtime and error-normalizer services. */
export class SafeOutputWriterFactory implements OutputWriterFactory {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  /** Creates a safe output writer bound to the supplied runtime. */
  public create(runtime: Ro<Runtime>): OutputWriter {
    const errors = new ErrnoErrorNormalizer();
    const calls = new ErrorMappingFsCallRunner(errors);
    const opener = new RuntimeOutputFileOpener({
      calls,
      runtime,
    });
    const chunks = new ShortWriteDetectingChunkWriter({ calls });
    const signalChecker = new FsAbortSignalChecker();
    const completeWriter = new RecursiveCompleteBufferWriter({
      chunks,
      signalChecker,
    });
    const dataWriter = new BufferOrStreamDataWriter({
      bufferGuard: new NodeBufferGuard(),
      writer: completeWriter,
    });
    return new SafeOutputWriter({
      abortChecker: signalChecker,
      boundaryResolver: this.boundaryResolver,
      dataWriter,
      errors,
      opener,
    });
  }
}
