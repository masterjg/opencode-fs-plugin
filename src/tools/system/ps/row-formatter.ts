import type { ColumnSpec as PsColumnSpec } from '@/tools/system/ps/column-spec.js';
import type { Row as PsRow } from '@/tools/system/ps/row.js';
import type { Ro } from '@/core/readonly/ro.js';

const ALIGN_LEFT = 'left';

const ALIGN_RIGHT = 'right';

const COMMAND_COLUMN_WIDTH = 0;

const PID_COLUMN_WIDTH = 6;

const PPID_COLUMN_WIDTH = 6;

const RSS_COLUMN_WIDTH = 10;

const STAT_COLUMN_WIDTH = 4;

const USER_COLUMN_WIDTH = 10;

/**
 * Formats process rows and headers into aligned table lines.
 */
export class RowFormatter {
  private readonly alignRight: string = ALIGN_RIGHT;

  private readonly columns: readonly PsColumnSpec[] = [
    {
      align: ALIGN_RIGHT,
      header: 'PID',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => String(row.pid),
      width: PID_COLUMN_WIDTH,
    },
    {
      align: ALIGN_RIGHT,
      header: 'PPID',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => String(row.ppid),
      width: PPID_COLUMN_WIDTH,
    },
    {
      align: ALIGN_LEFT,
      header: 'USER',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => row.user,
      width: USER_COLUMN_WIDTH,
    },
    {
      align: ALIGN_LEFT,
      header: 'STAT',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => row.state,
      width: STAT_COLUMN_WIDTH,
    },
    {
      align: ALIGN_RIGHT,
      header: 'RSS',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => String(row.rssBytes),
      width: RSS_COLUMN_WIDTH,
    },
    {
      align: ALIGN_LEFT,
      header: 'COMMAND',

      /**
       * Handles the value operation.
       *
       * @param row The row input.
       * @returns The resulting value.
       */
      value: (row: Ro<PsRow>): string => row.command,
      width: COMMAND_COLUMN_WIDTH,
    },
  ];

  /**
   * Formats the configured value.
   *
   * @param rows The rows input.
   * @param noHeader The no header input.
   * @returns The resulting value.
   */
  public format(rows: readonly Ro<PsRow>[], noHeader: boolean): string[] {
    const formatted: string[] = rows.map((row: Ro<PsRow>): string => this.formatRow(row));
    if (noHeader) {
      return formatted;
    }
    return [this.formatHeader(), ...formatted];
  }

  /**
   * Formats the header.
   *
   * @returns The resulting value.
   */
  private formatHeader(): string {
    return this.render((column: Ro<PsColumnSpec>): string => column.header);
  }

  /**
   * Formats the row.
   *
   * @param row The row input.
   * @returns The resulting value.
   */
  private formatRow(row: Ro<PsRow>): string {
    return this.render((column: Ro<PsColumnSpec>): string => column.value(row));
  }

  /**
   * Handles the pad operation.
   *
   * @param align The align input.
   * @param value The value input.
   * @param width The width input.
   * @returns The resulting value.
   */
  private pad(align: string, value: string, width: number): string {
    if (align === this.alignRight) {
      return value.padStart(width);
    }
    return value.padEnd(width);
  }

  /**
   * Renders the configured value.
   *
   * @param pick The pick input.
   * @returns The resulting value.
   */
  private render(pick: (column: Ro<PsColumnSpec>) => string): string {
    return this.columns.map(
      (column: Ro<PsColumnSpec>): string => this.pad(
        column.align,
        pick(column),
        column.width,
      ),
    )
      .join(' ');
  }
}
