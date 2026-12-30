import { CollectionSizes } from '@/core/collection-sizes.js';
import { CommandRangeOptionValidator } from '@/core/text/command-range-option-validator.js';
import { RangeDefaults } from '@/tools/text/shared/range-defaults.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';

/**
 * Resolves tail range counts and validates line/byte option pairs.
 */
export class RangeSelector {
  private readonly defaultLineCount: number = RangeDefaults.defaultLineCount;

  private readonly options: CommandRangeOptionValidator = new CommandRangeOptionValidator('tail');

  private readonly singleTargetCount: number = CollectionSizes.single;

  /**
   * Asserts the options.
   *
   * @param input The input argument.
   */
  public assertOptions(input: Ro<TailInput>): void {
    this.options.assertLinesOrBytes(input.lines, input.bytes);
  }

  /**
   * Handles the needs header operation.
   *
   * @param count The count input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public needsHeader(count: number, input: Ro<TailInput>): boolean {
    const notQuiet: boolean = !(input.quiet ?? false);
    const multi: boolean = count > this.singleTargetCount || (input.verbose ?? false);
    return notQuiet && multi;
  }

  /**
   * Handles the range for operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public rangeFor(input: Ro<TailInput>): TailRange {
    return {
      count: input.bytes ?? input.lines ?? this.defaultLineCount,
      input,
    };
  }
}
