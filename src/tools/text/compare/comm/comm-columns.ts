import type { Column as CommColumn } from '@/tools/text/compare/comm/column.js';

const COMMON_COLUMN: CommColumn = 3;

const LEFT_ONLY_COLUMN: CommColumn = 1;

const RIGHT_ONLY_COLUMN: CommColumn = 2;

/**
 * Column selectors for comm output rows.
 */
export class CommColumns {
  /**
   * Column shared by both inputs.
   */
  public static readonly common: CommColumn = COMMON_COLUMN;

  /**
   * Column present only in the left input.
   */
  public static readonly leftOnly: CommColumn = LEFT_ONLY_COLUMN;

  /**
   * Column present only in the right input.
   */
  public static readonly rightOnly: CommColumn = RIGHT_ONLY_COLUMN;
}
