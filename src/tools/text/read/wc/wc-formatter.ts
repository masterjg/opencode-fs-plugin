import type { Ro } from '@/core/readonly/ro.js';
import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';
import type { Counts as WcCounts } from '@/tools/text/read/wc/counts.js';
import type { Input as WcInput } from '@/tools/text/read/wc/input.js';
import type { NamedCounts as WcNamedCounts } from '@/tools/text/read/wc/named-counts.js';

/**
 * Formats wc count rows into aligned columns.
 */
export class WcFormatter {
  private readonly countColumnWidth: number = TextColumnWidths.countColumn;

  /**
   * Handles the columns operation.
   *
   * @param counts The counts input.
   * @param input The input argument.
   * @param defaults The defaults input.
   * @returns The resulting value.
   */
  private static columns(
    counts: Ro<WcCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): [boolean, number][] {
    return [
      [WcFormatter.enabled(defaults, input.lines), counts.lines],
      [WcFormatter.enabled(defaults, input.words), counts.words],
      [WcFormatter.enabled(defaults, input.bytes), counts.bytes],
      [input.chars ?? false, counts.chars],
      [input.maxLineLength ?? false, counts.maxLine],
    ];
  }

  /**
   * Handles the enabled operation.
   *
   * @param defaults The defaults input.
   * @param flag The flag input.
   * @returns The resulting value.
   */
  private static enabled(defaults: boolean, flag: boolean | undefined): boolean {
    return defaults || (flag ?? false);
  }

  /**
   * Formats the configured value.
   *
   * @param result The result input.
   * @param input The input argument.
   * @param defaults The defaults input.
   * @returns The resulting value.
   */
  public format(
    result: Ro<WcNamedCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): string {
    const values: number[] = [];
    for (const [enabled, value] of WcFormatter.columns(
      result.counts,
      input,
      defaults,
    )) {
      if (enabled) {
        values.push(value);
      }
    }
    const joined: string = values
      .map((value: number): string => String(value).padStart(this.countColumnWidth))
      .join(' ');
    return `${joined}${result.name === '' ? '' : ` ${result.name}`}`;
  }
}
