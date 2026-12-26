import type { Buf } from '../../support/readonly/buf.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { TextLineChunk } from './text-line-chunk.js';

/** Async byte-stream and line-stream operations shared by tools. */
export interface StreamReader {
  readonly collect: (stream: Ro<AsyncIterable<unknown>>, limit?: number) => Promise<Buffer>;
  readonly inputStream: (paths: readonly string[], stdin?: Ro<AsyncIterable<Buffer>>) => AsyncIterable<Buffer>;
  readonly lines: (stream: Ro<AsyncIterable<Buffer>>) => AsyncIterable<Ro<TextLineChunk>>;
  readonly readFiles: (paths: readonly string[]) => AsyncIterable<Buffer>;
  readonly singleChunk: (data: Buf) => AsyncIterable<Buffer>;
}
