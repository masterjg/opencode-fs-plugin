import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { StatView } from './stat-view.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';

/** Formats stat output as one terse space-separated line. */
export class StatTerseFormatter {
  private readonly numbers: Ro<StatNumberConverter>;

  /** Creates a terse formatter from a stat number converter. */
  public constructor(numbers: Ro<StatNumberConverter>) {
    this.numbers = numbers;
  }

  /** Formats one stat target as a single terse line. */
  public format(view: Ro<StatView>): string {
    const { requested, stats } = view;
    return [
      requested,
      String(this.numbers.toNumber(stats.size)),
      String(this.numbers.toNumber(stats.blocks)),
      this.numbers.toNumber(stats.mode).toString(SIXTEEN),
      String(this.numbers.toNumber(stats.uid)),
      String(this.numbers.toNumber(stats.gid)),
      String(this.numbers.toNumber(stats.dev)),
      String(this.numbers.toNumber(stats.ino)),
      String(this.numbers.toNumber(stats.nlink)),
      this.numbers.toNumber(stats.rdev).toString(SIXTEEN),
      String(Math.floor(this.numbers.toNumber(stats.atimeMs) / THOUSAND)),
      String(Math.floor(this.numbers.toNumber(stats.mtimeMs) / THOUSAND)),
      String(Math.floor(this.numbers.toNumber(stats.ctimeMs) / THOUSAND)),
      String(Math.floor(this.numbers.toNumber(stats.birthtimeMs) / THOUSAND)),
      String(this.numbers.toNumber(stats.blksize)),
    ].join(' ');
  }
}
