import { CommandRangeOptionValidator } from '@/tools/shared/text/command-range-option-validator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { HeadInput } from './head-input.js';
import type { HeadRangeSelection } from './head-range-selection.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { RangeOptionValidating } from '@/tools/shared/text/range-option-validating.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Selects head bytes or leading lines from streaming input. */
export class HeadRangeSelector implements HeadRangeSelection {
  private readonly absent: undefined = NO_VALUE;

  private readonly one: number = ONE;

  private readonly options: Ro<RangeOptionValidating> = new CommandRangeOptionValidator('head');

  private readonly stream: Ro<StreamReader>;

  private readonly ten: number = TEN;

  private readonly zero: number = ZERO;

  public constructor(stream: Ro<StreamReader>) {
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
    const count: number = input.lines ?? this.ten;
    const skip: number = input.skip ?? this.zero;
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
    let seen: number = this.zero;
    let taken: number = this.zero;
    for await (const line of this.stream.lines(stream)) {
      const lineNumber: number = seen;
      seen += this.one;
      if (lineNumber < skip) {
        continue;
      }
      output.push(`${line.text}${line.newline ? '\n' : ''}`);
      taken += this.one;
      if (taken >= count) {
        break;
      }
    }
    return Buffer.from(output.join(''), 'utf8');
  }
}
