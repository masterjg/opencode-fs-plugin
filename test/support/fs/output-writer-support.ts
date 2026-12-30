import * as path from 'node:path';
import type { Buf } from '@/core/readonly/buf.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import { createOutputComponents } from '@support/fs/create-output-components.js';
import type { FileHandle } from 'node:fs/promises';
import type { OutputComponents } from '@support/fs/output-components.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SafeOutputWriter } from '@/core/fs/output/safe-output-writer.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TestRuntime } from '@support/test-runtime.js';

const CHUNK_DATA_ARGUMENT_INDEX = 1;

const CHUNK_OFFSET_ARGUMENT_INDEX = 3;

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

/**
 * Creates the fixture.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @param sandbox The sandbox input.
 * @returns The resulting value.
 */
const makeFixture = (
  runtime: Ro<TestRuntime>,
  root: string,
  sandbox: Sandbox,
): OutputFixture => {
  const components = createOutputComponents(runtime);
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

/**
 * Handles the recording chunk writer operation.
 *
 * @param sizes The sizes input.
 * @returns The resulting value.
 */
const recordingChunkWriter = (sizes: readonly number[]): RecordingChunkWriter => {
  const offsets: number[] = [];
  let index: number = SequenceIndexes.first;
  const writer: ChunkWriter = {
    /**
     * Writes the configured value.
     *
     * @param args The args input.
     * @returns The resulting value.
     */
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

/**
 * Handles the failing stream operation.
 *
 * @param message The message input.
 * @returns The resulting value.
 */
const failingStream = (message: string): AsyncIterable<Buffer> => ({
  /**
   * Handles the symbol async iterator operation.
   *
   * @yields The generated value.
   */
  async *[Symbol.asyncIterator](): AsyncGenerator<Buffer> {
    await Promise.resolve();
    yield Buffer.from('partial');
    throw new Error(message);
  },
});

/**
 * Handles the with open handle operation.
 *
 * @param fixture The fixture input.
 * @param name The name input.
 * @param run The run input.
 */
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

/**
 * Handles the with output writer operation.
 *
 * @param run The run input.
 */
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

/**
 * Shared output-writer fixtures and chunk recorder helpers.
 */
export const outputWriterSupport = {
  failingStream,
  recordingChunkWriter,
  withOpenHandle,
  withOutputWriter,
};
