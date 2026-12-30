import { NumberRadices } from '@/core/number-radices.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { View as StatView } from '@/tools/filesystem/inspect/stat/view.js';
import { TimeUnits } from '@/core/time-units.js';

/**
 * Formats stat output as one terse space-separated line.
 */
export class TerseFormatter {
  private readonly numbers: NumericStatConverter;

  /**
   * Creates a terse formatter from a stat number converter.
   *
   * @param numbers The numbers input.
   */
  public constructor(numbers: NumericStatConverter) {
    this.numbers = numbers;
  }

  /**
   * Formats one stat target as a single terse line.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  public format(view: Ro<StatView>): string {
    const { requested, stats } = view;
    return [
      requested,
      String(this.numbers.toNumber(stats.size)),
      String(this.numbers.toNumber(stats.blocks)),
      this.numbers.toNumber(stats.mode).toString(NumberRadices.hexadecimal),
      String(this.numbers.toNumber(stats.uid)),
      String(this.numbers.toNumber(stats.gid)),
      String(this.numbers.toNumber(stats.dev)),
      String(this.numbers.toNumber(stats.ino)),
      String(this.numbers.toNumber(stats.nlink)),
      this.numbers.toNumber(stats.rdev).toString(NumberRadices.hexadecimal),
      String(Math.floor(this.numbers.toNumber(stats.atimeMs) / TimeUnits.millisecondsPerSecond)),
      String(Math.floor(this.numbers.toNumber(stats.mtimeMs) / TimeUnits.millisecondsPerSecond)),
      String(Math.floor(this.numbers.toNumber(stats.ctimeMs) / TimeUnits.millisecondsPerSecond)),
      String(Math.floor(this.numbers.toNumber(stats.birthtimeMs) / TimeUnits.millisecondsPerSecond)),
      String(this.numbers.toNumber(stats.blksize)),
    ].join(' ');
  }
}
