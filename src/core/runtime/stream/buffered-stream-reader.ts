import type { Buf } from '../../support/readonly/buf.js';
import { createReadStream } from 'node:fs';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import { FsError } from '../../support/errors/fs-error.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { StreamReader } from './stream-reader.js';
import { TEN } from '../../support/numbers/ten.js';
import type { TextLineChunk } from './text-line-chunk.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Stream reader that collects, splits, and concatenates async buffer sources. */
export class BufferedStreamReader implements StreamReader {
  private readonly errors: ErrorNormalizer;

  private readonly newline: string = String.fromCharCode(TEN);

  public constructor(errors: ErrorNormalizer) {
    this.errors = errors;
  }

  public async collect(
    stream: Ro<AsyncIterable<unknown>>,
    limit: number = Number.POSITIVE_INFINITY,
  ): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let total: number = ZERO;
    for await (const chunk of stream) {
      const data: Buffer = this.asBufferChunk(chunk);
      if (total + data.length > limit) {
        chunks.push(data.subarray(ZERO, Math.max(ZERO, limit - total)));
        break;
      }
      chunks.push(data);
      total += data.length;
    }
    return Buffer.concat(chunks);
  }

  public async *inputStream(
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): AsyncGenerator<Buffer> {
    if (paths.length > ZERO) {
      yield *this.readFiles(paths);
      return;
    }
    if (typeof stdin === 'undefined') {
      throw new FsError('no input files and no stdin.', 'invalid');
    }
    yield *stdin;
  }

  public async *lines(stream: Ro<AsyncIterable<Buffer>>): AsyncGenerator<Ro<TextLineChunk>> {
    let buffer: string = '';
    for await (const chunk of stream) {
      buffer += chunk.toString('utf8');
      for (;;) {
        const index: number = buffer.indexOf(this.newline);
        if (index < ZERO) {
          break;
        }
        const line: Ro<TextLineChunk> = { newline: true, text: buffer.slice(ZERO, index) };
        yield line;
        buffer = buffer.slice(index + ONE);
      }
    }
    if (buffer.length > ZERO) {
      const tail: Ro<TextLineChunk> = { newline: false, text: buffer };
      yield tail;
    }
  }

  public async *readFiles(paths: readonly string[]): AsyncGenerator<Buffer> {
    for (const file of paths) {
      yield *this.streamFile(file);
    }
  }

  public async *singleChunk(data: Buf): AsyncGenerator<Buffer> {
    yield await Promise.resolve(this.assertBufferValue(data));
  }

  private asBufferChunk(value: unknown): Buffer {
    if (Buffer.isBuffer(value)) {
      return value;
    }
    if (typeof value === 'string') {
      return Buffer.from(value);
    }
    throw this.errors.from(new TypeError('Expected a Buffer chunk.'), 'io');
  }

  private assertBufferValue(data: unknown): Buffer {
    if (!Buffer.isBuffer(data)) {
      throw this.errors.from(new TypeError('Expected a Buffer chunk.'), 'io');
    }
    return Buffer.from(data);
  }

  private async *streamFile(file: string): AsyncGenerator<Buffer> {
    const stream = createReadStream(file);
    try {
      for await (const chunk of stream) {
        yield this.asBufferChunk(chunk);
      }
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
