import * as fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import type { ReadStream } from "node:fs";
import { FsError, fromErrno } from "./errors.js";

/**
 * Reads files or stdin as an async chunk stream.
 *
 * @param {readonly string[]} paths
 * @returns {AsyncGenerator<Buffer>}
 */
export async function* readFiles(paths: readonly string[]): AsyncGenerator<Buffer> {
  for (const file of paths) {
    const stream: ReadStream = createReadStream(file);
    try {
      for await (const chunk of stream) yield chunk as Buffer;
    } catch (error: unknown) {
      throw fromErrno(error);
    }
  }
}

/**
 * Selects file or stdin input as an async stream.
 * @primary
 *
 * @param {readonly string[]} paths
 * @param {AsyncIterable<Buffer> | undefined} stdin
 * @returns {AsyncGenerator<Buffer>}
 */
export async function* inputStream(
  paths: readonly string[],
  stdin: AsyncIterable<Buffer> | undefined,
): AsyncGenerator<Buffer> {
  if (paths.length > 0) {
    yield* readFiles(paths);
    return;
  }
  if (stdin === undefined) throw new FsError("no input files and no stdin.", "invalid");
  yield* stdin;
}

/**
 * Wraps one buffer as a single-chunk async iterable.
 *
 * @param {Buffer} data
 * @returns {AsyncIterable<Buffer>}
 */
export function singleChunk(data: Buffer): AsyncIterable<Buffer> {
  return {
    [Symbol.asyncIterator]: (): AsyncIterator<Buffer> => {
      let sent: boolean = false;
      return {
        next: (): Promise<IteratorResult<Buffer>> => {
          if (sent) return Promise.resolve({ done: true, value: undefined });
          sent = true;
          return Promise.resolve({ done: false, value: data });
        },
      };
    },
  };
}

/**
 * Collects an async iterable into one buffer.
 *
 * @param {AsyncIterable<Buffer>} stream
 * @param {number} [limit]
 * @returns {Promise<Buffer>}
 */
export async function collect(
  stream: AsyncIterable<Buffer>,
  limit: number = Number.POSITIVE_INFINITY,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of stream) {
    if (total + chunk.length > limit) {
      chunks.push(chunk.subarray(0, Math.max(0, limit - total)));
      break;
    }
    chunks.push(chunk);
    total += chunk.length;
  }
  return Buffer.concat(chunks);
}

/**
 * Splits an async text stream into lines.
 *
 * @param {AsyncIterable<Buffer>} stream
 * @returns {AsyncGenerator<{ text: string; newline: boolean }>}
 */
export async function* lines(
  stream: AsyncIterable<Buffer>,
): AsyncGenerator<{ text: string; newline: boolean }> {
  let buffer: string = "";
  for await (const chunk of stream) {
    buffer += chunk.toString("utf8");
    for (;;) {
      const index: number = buffer.indexOf("\n");
      if (index < 0) break;
      yield { text: buffer.slice(0, index), newline: true };
      buffer = buffer.slice(index + 1);
    }
  }
  if (buffer.length > 0) yield { text: buffer, newline: false };
}

/**
 * Writes a buffer or async stream to a file.
 *
 * @param {string} path
 * @param {AsyncIterable<Buffer> | Buffer} data
 * @param {boolean} [append]
 * @returns {Promise<void>}
 */
export async function writeAll(path: string, data: AsyncIterable<Buffer> | Buffer, append?: boolean): Promise<void> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(path, append ? "a" : "w");
    if (Buffer.isBuffer(data)) {
      await handle.write(data);
    } else {
      for await (const chunk of data) await handle.write(chunk);
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  } finally {
    await handle?.close();
  }
}

/**
 * Converts text to a UTF-8 buffer.
 *
 * @param {string} text
 * @returns {Buffer}
 */
export function toBuffer(text: string): Buffer {
  return Buffer.from(text, "utf8");
}
