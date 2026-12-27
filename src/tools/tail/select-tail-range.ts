import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailInput } from './tail-input.js';
import type { TailRange } from './tail-range.js';
import type { TailRangeSelecting } from './tail-range-selecting.js';
import { TEN } from '@/core/support/numbers/ten.js';

/** Resolves tail range counts and validates line/byte option pairs. */
export class TailRangeSelector implements TailRangeSelecting {
  private readonly absent: undefined = NO_VALUE;

  private readonly one: number = ONE;

  private readonly ten: number = TEN;

  public assertOptions(input: Ro<TailInput>): void {
    if (input.lines !== this.absent && input.bytes !== this.absent) {
      throw new FsError('tail accepts either lines or bytes, not both.', 'invalid');
    }
  }

  public needsHeader(count: number, input: Ro<TailInput>): boolean {
    const notQuiet: boolean = !(input.quiet ?? false);
    const multi: boolean = count > this.one || (input.verbose ?? false);
    return notQuiet && multi;
  }

  public rangeFor(input: Ro<TailInput>): TailRange {
    return {
      count: input.bytes ?? input.lines ?? this.ten,
      input,
    };
  }
}
