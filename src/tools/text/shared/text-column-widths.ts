const COUNT_COLUMN_WIDTH = 7;

const LINE_NUMBER_COLUMN_WIDTH = 6;

/**
 * Standard text output column widths.
 */
export class TextColumnWidths {
  /**
   * Width of the count column in wc and uniq output.
   */
  public static readonly countColumn = COUNT_COLUMN_WIDTH;

  /**
   * Width of the line-number column in cat and nl output.
   */
  public static readonly lineNumberColumn = LINE_NUMBER_COLUMN_WIDTH;
}
