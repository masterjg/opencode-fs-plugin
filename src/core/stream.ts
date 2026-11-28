/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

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
  for (const file of (((paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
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
  for await (const chunk of (((stream as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) {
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
  for await (const chunk of (((stream as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) {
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
export async function writeAll(path: string, data: AsyncIterable<Buffer> | Buffer, append: boolean = false): Promise<void> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(path, append ? "a" : "w");
    if (Buffer.isBuffer(data)) {
      await handle.write(data);
    } else {
      for await (const chunk of (((data as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) await handle.write(chunk);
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
