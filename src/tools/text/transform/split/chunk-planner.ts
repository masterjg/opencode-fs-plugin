import type { Buf } from '@/core/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Options as SplitOptions } from '@/tools/text/transform/split/options.js';

const ALPHABET_LENGTH = 26;

const ASCII_LOWER_A = 97;

const EMPTY_CHUNK_SIZE = 0;

const NEWLINE = '\n';

/**
 * Splits buffers into byte or line chunks and derives output names.
 */
export class ChunkPlanner {
  private readonly alphabetLength: number = ALPHABET_LENGTH;

  private readonly asciiLowerA: number = ASCII_LOWER_A;

  private readonly emptyChunkSize: number = EMPTY_CHUNK_SIZE;

  private readonly newline: string = NEWLINE;

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  /**
   * Splits data into fixed-size byte chunks.
   *
   * @param data The data input.
   * @param size The size input.
   * @returns The resulting value.
   */
  public bytes(data: Buf, size: number): Buffer[] {
    const chunks: Buffer[] = [];
    let offset: number = SequenceIndexes.first;
    while (offset < data.length) {
      chunks.push(data.subarray(offset, offset + size));
      offset += size;
    }
    return chunks.length === CollectionSizes.empty ? [Buffer.alloc(this.emptyChunkSize)] : chunks;
  }

  /**
   * Splits data into chunks containing at most the requested line count.
   *
   * @param data The data input.
   * @param size The size input.
   * @returns The resulting value.
   */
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
    if (current.length > CollectionSizes.empty) {
      chunks.push(current.join(''));
    }
    if (chunks.length === CollectionSizes.empty) {
      chunks.push('');
    }
    return chunks.map((chunk: string): Buffer => Buffer.from(chunk, 'utf8'));
  }

  /**
   * Builds chunk output names for the requested count and options.
   *
   * @param count The count input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public names(count: number, options: Ro<SplitOptions>): string[] {
    const names: string[] = [];
    for (let index: number = SequenceIndexes.first; index < count; index += SequenceIndexes.next) {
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

  /**
   * Rejects a chunk count that cannot be named with the suffix length.
   *
   * @param count The count input.
   * @param suffixLength The suffix length input.
   * @param numeric The numeric input.
   */
  public validateCapacity(count: number, suffixLength: number, numeric: boolean): void {
    const capacity: number = (numeric ? NumberRadices.decimal : this.alphabetLength) ** suffixLength;
    if (count > capacity) {
      throw new FsError(`Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`, 'invalid');
    }
  }

  /**
   * Handles the suffix operation.
   *
   * @param index The index input.
   * @param length The length input.
   * @param numeric The numeric input.
   * @returns The resulting value.
   */
  private suffix(index: number, length: number, numeric: boolean): string {
    if (numeric) {
      return String(index).padStart(length, '0');
    }
    let value: number = index;
    let text: string = '';
    for (let position: number = SequenceIndexes.first; position < length; position += SequenceIndexes.next) {
      const offset: number = value % this.alphabetLength;
      text = String.fromCharCode(this.asciiLowerA + offset) + text;
      value = Math.floor(value / this.alphabetLength);
    }
    return text;
  }
}
