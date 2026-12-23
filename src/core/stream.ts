import { createReadStream, type ReadStream } from 'node:fs';
import { type DeepReadonly, isBufferValue } from './readonly.js';
import { fromErrno, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import { fs } from './runtime.js';
import { NO_VALUE } from './absent.js';

/**
 * Narrows a streamed chunk to bytes.
 *
 * @param value - Chunk emitted by a stream.
 * @returns The chunk as a buffer.
 */
export const asBufferChunk = (value: unknown): Buffer => {
  if (Buffer.isBuffer(value)) {
    return value;
  }
  if (typeof value === 'string') {
    return Buffer.from(value);
  }
  throw new FsError('Expected a Buffer chunk.', 'io');
};

/**
 * Reads files or stdin as an async chunk stream.
 *
 * @param paths -
 * @returns
 */
const streamFile = async function *streamFile(file: string): AsyncGenerator<Buffer> {
  const stream: ReadStream = createReadStream(file);
  try {
    for await (const chunk of stream) {
      yield asBufferChunk(chunk);
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};
export const readFiles = async function *readFiles(paths: readonly string[]): AsyncGenerator<Buffer> {
  for (const file of paths) {
    yield *streamFile(file);
  }
};

/**
 * Selects file or stdin input as an async stream.
 *
 * @param paths -
 * @param stdin -
 * @returns
 */
export const inputStream = async function *inputStream(
  paths: readonly string[],
  stdin: DeepReadonly<AsyncIterable<Buffer> | undefined>,
): AsyncGenerator<Buffer> {
  if (paths.length > ZERO) {
    yield *readFiles(paths);
    return;
  }
  if (typeof stdin === 'undefined') {
    throw new FsError('no input files and no stdin.', 'invalid');
  }
  yield *stdin;
};

/**
 * Wraps one buffer as a single-chunk async iterable.
 *
 * @param data -
 * @returns
 */
export const singleChunk = (data: DeepReadonly<Buffer>): AsyncIterable<Buffer> => ({
  [Symbol.asyncIterator]: (): AsyncIterator<Buffer> => {
    let sent: boolean = false;
    return {
      next: async (): Promise<IteratorResult<Buffer>> => {
        if (sent) {
          return await Promise.resolve({ done: true, value: NO_VALUE });
        }
        sent = true;
        return await Promise.resolve({ done: false, value: data });
      },
    };
  },
});

/**
 * Collects an async iterable into one buffer.
 *
 * @param stream -
 * @param limit -
 * @returns
 */
export const collect = async (
  stream: DeepReadonly<AsyncIterable<unknown>>,
  limit: number = Number.POSITIVE_INFINITY,
): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of stream) {
    const data: Buffer = asBufferChunk(chunk);
    if (total + data.length > limit) {
      chunks.push(data.subarray(ZERO, Math.max(ZERO, limit - total)));
      break;
    }
    chunks.push(data);
    total += data.length;
  }
  return Buffer.concat(chunks);
};

/**
 * Splits an async text stream into lines.
 *
 * @param stream -
 * @returns
 */
export const lines = async function *lines(
  stream: DeepReadonly<AsyncIterable<Buffer>>,
): AsyncGenerator<{ newline: boolean; text: string }> {
  let buffer: string = '';
  for await (const chunk of stream) {
    buffer += chunk.toString('utf8');
    for (;;) {
      const index: number = buffer.indexOf('\n');
      if (index < ZERO) {
        break;
      }
      yield { newline: true, text: buffer.slice(ZERO, index) };
      buffer = buffer.slice(index + ONE);
    }
  }
  if (buffer.length > ZERO) {
    yield { newline: false, text: buffer };
  }
};

/**
 * Writes a buffer or async stream to a file.
 *
 * @param path -
 * @param data -
 * @param append -
 * @returns
 */
export const writeAll = async (
  path: string,
  data: DeepReadonly<AsyncIterable<Buffer> | Buffer>,
  append?: boolean,
): Promise<void> => {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(path, append ?? false ? 'a' : 'w');
    if (isBufferValue(data)) {
      await handle.write(Buffer.from(
        data.buffer,
        data.byteOffset,
        data.byteLength,
      ));
    } else {
      for await (const chunk of data) {
        await handle.write(chunk);
      }
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  } finally {
    await handle?.close();
  }
};
