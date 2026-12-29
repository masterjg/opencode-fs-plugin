import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';

/** Prefixes cat lines with a six-column, right-aligned line number. */
export class Numberer {
  private readonly columnWidth: number = TextColumnWidths.lineNumberColumn;

  public number(text: string, count: number): string {
    return `${String(count).padStart(this.columnWidth)}\t${text}`;
  }
}
