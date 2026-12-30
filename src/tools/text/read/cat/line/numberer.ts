import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';

/**
 * Prefixes cat lines with a six-column, right-aligned line number.
 */
export class Numberer {
  private readonly columnWidth: number = TextColumnWidths.lineNumberColumn;

  /**
   * Handles the number operation.
   *
   * @param text The text input.
   * @param count The count input.
   * @returns The resulting value.
   */
  public number(text: string, count: number): string {
    return `${String(count).padStart(this.columnWidth)}\t${text}`;
  }
}
