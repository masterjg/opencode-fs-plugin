import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { CommandRangeOptionValidator } from '@/core/text/command-range-option-validator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Input as HeadInput } from './input.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { RangeDefaults } from '../../shared/range-defaults.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

/** Selects head bytes or leading lines from streaming input. */
export class RangeSelector {
  private readonly absent: undefined = NO_VALUE;

  private readonly options: CommandRangeOptionValidator = new CommandRangeOptionValidator('head');

  private readonly stream: BufferedStreamReader;

  public constructor(stream: BufferedStreamReader) {
    this.stream = stream;
  }

  public assertOptions(input: Ro<HeadInput>): void {
    this.options.assertLinesOrBytes(input.lines, input.bytes);
    if (input.skip !== this.absent && input.bytes !== this.absent) {
      throw new FsError('head skip applies to lines, not bytes.', 'invalid');
    }
  }

  public async select(
    stream: Ro<AsyncIterable<Buffer>>,
    input: Ro<HeadInput>,
  ): Promise<Buffer> {
    if (input.bytes !== this.absent) {
      return await this.stream.collect(stream, input.bytes);
    }
    const count: number = input.lines ?? RangeDefaults.defaultLineCount;
    const skip: number = input.skip ?? CollectionSizes.empty;
    return await this.takeLines(
      stream,
      count,
      skip,
    );
  }

  private async takeLines(
    stream: Ro<AsyncIterable<Buffer>>,
    count: number,
    skip: number,
  ): Promise<Buffer> {
    const output: string[] = [];
    let seen: number = CollectionSizes.empty;
    let taken: number = CollectionSizes.empty;
    for await (const line of this.stream.lines(stream)) {
      const lineNumber: number = seen;
      seen += SequenceIndexes.next;
      if (lineNumber < skip) {
        continue;
      }
      output.push(`${line.text}${line.newline ? '\n' : ''}`);
      taken += SequenceIndexes.next;
      if (taken >= count) {
        break;
      }
    }
    return Buffer.from(output.join(''), 'utf8');
  }
}
