import { Digits } from '@/core/support/numbers/digits.js';
import type { ColumnSpec as PsColumnSpec } from '@/tools/system/ps/column-spec.js';
import type { Row as PsRow } from '@/tools/system/ps/row.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const ALIGN_LEFT = 'left';
const ALIGN_RIGHT = 'right';

/** Formats process rows and headers into aligned table lines. */
export class RowFormatter {
  private readonly alignRight: string = ALIGN_RIGHT;

  private readonly columns: readonly PsColumnSpec[] = [
    {
      align: ALIGN_RIGHT,
      header: 'PID',
      value: (row: Ro<PsRow>): string => String(row.pid),
      width: Digits.six,
    },
    {
      align: ALIGN_RIGHT,
      header: 'PPID',
      value: (row: Ro<PsRow>): string => String(row.ppid),
      width: Digits.six,
    },
    {
      align: ALIGN_LEFT,
      header: 'USER',
      value: (row: Ro<PsRow>): string => row.user,
      width: Values.ten,
    },
    {
      align: ALIGN_LEFT,
      header: 'STAT',
      value: (row: Ro<PsRow>): string => row.state,
      width: Digits.four,
    },
    {
      align: ALIGN_RIGHT,
      header: 'RSS',
      value: (row: Ro<PsRow>): string => String(row.rssBytes),
      width: Values.ten,
    },
    {
      align: ALIGN_LEFT,
      header: 'COMMAND',
      value: (row: Ro<PsRow>): string => row.command,
      width: Digits.zero,
    },
  ];

  public format(rows: readonly Ro<PsRow>[], noHeader: boolean): string[] {
    const formatted: string[] = rows.map((row: Ro<PsRow>): string => this.formatRow(row));
    if (noHeader) {
      return formatted;
    }
    return [this.formatHeader(), ...formatted];
  }

  private formatHeader(): string {
    return this.render((column: Ro<PsColumnSpec>): string => column.header);
  }

  private formatRow(row: Ro<PsRow>): string {
    return this.render((column: Ro<PsColumnSpec>): string => column.value(row));
  }

  private pad(align: string, value: string, width: number): string {
    if (align === this.alignRight) {
      return value.padStart(width);
    }
    return value.padEnd(width);
  }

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
