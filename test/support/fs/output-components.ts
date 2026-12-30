import type { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import type { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import type { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';

/**
 * Output writer components shared by fixtures.
 */
export interface OutputComponents {
  readonly boundary: ParentDirectoryBoundaryResolver;
  readonly calls: ErrorMappingFsCallRunner;
  readonly chunks: ShortWriteDetectingChunkWriter;
  readonly completeWriter: RecursiveCompleteBufferWriter;
  readonly dataWriter: BufferOrStreamDataWriter;
  readonly errors: ErrnoErrorNormalizer;
  readonly opener: RuntimeOutputFileOpener;
  readonly signalChecker: FsAbortSignalChecker;
}
