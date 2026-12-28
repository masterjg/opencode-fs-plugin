import { CommandRangeOptionValidator } from '@/core/text/command-range-option-validator.js';
import { ONE } from '@/core/support/numbers/one.js';

import type { Ro } from '@/core/support/readonly/ro.js';
import type { TailInput } from './tail-input.js';
import type { TailRange } from './tail-range.js';

import { TEN } from '@/core/support/numbers/ten.js';

/** Resolves tail range counts and validates line/byte option pairs. */
export class TailRangeSelector {
  private readonly one: number = ONE;

  private readonly options: CommandRangeOptionValidator = new CommandRangeOptionValidator('tail');

  private readonly ten: number = TEN;

  public assertOptions(input: Ro<TailInput>): void {
    this.options.assertLinesOrBytes(input.lines, input.bytes);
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
