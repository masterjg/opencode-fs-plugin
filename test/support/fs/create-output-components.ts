import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NodeBufferGuard } from '@/core/readonly/node-buffer-guard.js';
import type { OutputComponents } from '@support/fs/output-components.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';
import type { TestRuntime } from '@support/test-runtime.js';

/**
 * Creates the components.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
export const createOutputComponents = (runtime: Ro<TestRuntime>): OutputComponents => {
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
  return {
    boundary: new ParentDirectoryBoundaryResolver(),
    calls,
    chunks,
    completeWriter,
    dataWriter,
    errors,
    opener,
    signalChecker,
  };
};
