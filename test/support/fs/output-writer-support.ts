import * as path from 'node:path';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferOrStreamDataWriter } from '@/core/fs/output/buffer-or-stream-data-writer.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { FileHandle } from 'node:fs/promises';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NodeBufferGuard } from '@/core/support/readonly/node-buffer-guard.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RuntimeOutputFileOpener } from '@/core/fs/output/runtime-output-file-opener.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { ShortWriteDetectingChunkWriter } from '@/core/fs/output/short-write-detecting-chunk-writer.js';
import type { TestRuntime } from '@support/test-runtime.js';

const CHUNK_DATA_ARGUMENT_INDEX = 1;
const CHUNK_OFFSET_ARGUMENT_INDEX = 3;

interface OutputComponents {
  readonly boundary: ParentDirectoryBoundaryResolver;
  readonly calls: ErrorMappingFsCallRunner;
  readonly chunks: ShortWriteDetectingChunkWriter;
  readonly completeWriter: RecursiveCompleteBufferWriter;
  readonly dataWriter: BufferOrStreamDataWriter;
  readonly errors: ErrnoErrorNormalizer;
  readonly opener: RuntimeOutputFileOpener;
  readonly signalChecker: FsAbortSignalChecker;
}

interface OutputFixture extends OutputComponents {
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Sandbox;
  readonly writer: SafeOutputWriter;
}

interface RecordingChunkWriter {
  readonly offsets: number[];
  readonly writer: ChunkWriter;
}

const createComponents = (runtime: Ro<TestRuntime>): OutputComponents => {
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

const makeFixture = (
  runtime: Ro<TestRuntime>,
  root: string,
  sandbox: Sandbox,
): OutputFixture => {
  const components = createComponents(runtime);
  return {
    ...components,
    root,
    runtime,
    sandbox,
    writer: new SafeOutputWriter({
      abortChecker: components.signalChecker,
      boundaryResolver: components.boundary,
      dataWriter: components.dataWriter,
      errors: components.errors,
      opener: components.opener,
    }),
  };
};

const recordingChunkWriter = (sizes: readonly number[]): RecordingChunkWriter => {
  const offsets: number[] = [];
  let index: number = SequenceIndexes.first;
  const writer: ChunkWriter = {
    write: async (
      ...args: readonly [...Parameters<ChunkWriter['write']>]
    ): Promise<number> => {
      const data: Buf = args[CHUNK_DATA_ARGUMENT_INDEX];
      const offset: number = args[CHUNK_OFFSET_ARGUMENT_INDEX];
      offsets.push(offset);
      const remaining: number = data.length - offset;
      const requested: number = sizes[index] ?? remaining;
      index += SequenceIndexes.next;
      return await Promise.resolve(Math.min(requested, remaining));
    },
  };
  return { offsets, writer };
};

const failingStream = (message: string): AsyncIterable<Buffer> => ({
  async *[Symbol.asyncIterator](): AsyncGenerator<Buffer> {
    await Promise.resolve();
    yield Buffer.from('partial');
    throw new Error(message);
  },
});

const withOpenHandle = async (
  fixture: Ro<OutputFixture>,
  name: string,
  run: (opened: Ro<FileHandle>) => Promise<void>,
): Promise<void> => {
  const handle = await fixture.writer.open(path.join(fixture.root, name));
  try {
    await run(handle);
  } finally {
    await handle.close();
  }
};

const withOutputWriter = async (
  run: (fixture: Ro<OutputFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await run(makeFixture(
      fixture.runtime,
      fixture.root,
      fixture.sandbox,
    ));
  });
};

/** Shared output-writer fixtures and chunk recorder helpers. */
export const outputWriterSupport = {
  failingStream,
  recordingChunkWriter,
  withOpenHandle,
  withOutputWriter,
};
