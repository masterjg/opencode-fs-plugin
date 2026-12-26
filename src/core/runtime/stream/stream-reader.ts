import type { Ro } from '../../support/readonly/ro.js';
import type { TextLineChunk } from './text-line-chunk.js';

/** Async byte-stream and line-stream operations shared by tools. */
export interface StreamReader {
  collect(stream: Ro<AsyncIterable<unknown>>, limit?: number): Promise<Buffer>;
  inputStream(paths: readonly string[], stdin?: Ro<AsyncIterable<Buffer>>): AsyncIterable<Buffer>;
  lines(stream: Ro<AsyncIterable<Buffer>>): AsyncIterable<Ro<TextLineChunk>>;
  readFiles(paths: readonly string[]): AsyncIterable<Buffer>;
  singleChunk(data: Buffer): AsyncIterable<Buffer>;
}
