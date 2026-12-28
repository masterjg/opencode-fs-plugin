import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { ChunkPlanner } from './chunk-planner.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SplitOptions } from './split-options.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const ALPHABET_LENGTH = 26;
const ASCII_LOWER_A = 97;
const NEWLINE = '\n';

/** Splits buffers into byte or line chunks and derives output names. */
export class SplitChunkPlanner implements ChunkPlanner {
  private readonly alphabetLength: number = ALPHABET_LENGTH;

  private readonly asciiLowerA: number = ASCII_LOWER_A;

  private readonly newline: string = NEWLINE;

  private readonly one: number = ONE;

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly ten: number = TEN;

  private readonly zero: number = ZERO;

  /** Splits data into fixed-size byte chunks. */
  public bytes(data: Buf, size: number): Buffer[] {
    const chunks: Buffer[] = [];
    let offset: number = this.zero;
    while (offset < data.length) {
      chunks.push(data.subarray(offset, offset + size));
      offset += size;
    }
    return chunks.length === this.zero ? [Buffer.alloc(this.zero)] : chunks;
  }

  /** Splits data into chunks containing at most the requested line count. */
  public async lines(data: Buf, size: number): Promise<Buffer[]> {
    const chunks: string[] = [];
    let current: string[] = [];
    const lineStream = this.reader.lines(this.reader.singleChunk(data));
    for await (const line of lineStream) {
      current.push(line.text + (line.newline ? this.newline : ''));
      if (current.length === size) {
        chunks.push(current.join(''));
        current = [];
      }
    }
    if (current.length > this.zero) {
      chunks.push(current.join(''));
    }
    if (chunks.length === this.zero) {
      chunks.push('');
    }
    return chunks.map((chunk: string): Buffer => Buffer.from(chunk, 'utf8'));
  }

  /** Builds chunk output names for the requested count and options. */
  public names(count: number, options: Ro<SplitOptions>): string[] {
    const names: string[] = [];
    for (let index: number = this.zero; index < count; index += this.one) {
      names.push(
        `${options.prefix}${this.suffix(
          index,
          options.suffixLength,
          options.numeric,
        )}${options.additional}`,
      );
    }
    return names;
  }

  /** Rejects a chunk count that cannot be named with the suffix length. */
  public validateCapacity(count: number, suffixLength: number, numeric: boolean): void {
    const capacity: number = (numeric ? this.ten : this.alphabetLength) ** suffixLength;
    if (count > capacity) {
      throw new FsError(`Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`, 'invalid');
    }
  }

  private suffix(index: number, length: number, numeric: boolean): string {
    if (numeric) {
      return String(index).padStart(length, '0');
    }
    let value: number = index;
    let text: string = '';
    for (let position: number = this.zero; position < length; position += this.one) {
      const offset: number = value % this.alphabetLength;
      text = String.fromCharCode(this.asciiLowerA + offset) + text;
      value = Math.floor(value / this.alphabetLength);
    }
    return text;
  }
}
