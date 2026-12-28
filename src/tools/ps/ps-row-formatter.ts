import { FOUR } from '@/core/support/numbers/four.js';
import type { PsColumnSpec } from '@/tools/ps/ps-column-spec.js';
import type { PsRow } from '@/tools/ps/ps-row.js';
import type { PsTableFormatter } from '@/tools/ps/ps-table-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/six.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const ALIGN_LEFT = 'left';
const ALIGN_RIGHT = 'right';

/** Formats process rows and headers into aligned table lines. */
export class PsRowFormatter implements PsTableFormatter {
  private readonly alignRight: string = ALIGN_RIGHT;

  private readonly columns: readonly PsColumnSpec[] = [
    {
      align: ALIGN_RIGHT,
      header: 'PID',
      value: (row: Ro<PsRow>): string => String(row.pid),
      width: SIX,
    },
    {
      align: ALIGN_RIGHT,
      header: 'PPID',
      value: (row: Ro<PsRow>): string => String(row.ppid),
      width: SIX,
    },
    {
      align: ALIGN_LEFT,
      header: 'USER',
      value: (row: Ro<PsRow>): string => row.user,
      width: TEN,
    },
    {
      align: ALIGN_LEFT,
      header: 'STAT',
      value: (row: Ro<PsRow>): string => row.state,
      width: FOUR,
    },
    {
      align: ALIGN_RIGHT,
      header: 'RSS',
      value: (row: Ro<PsRow>): string => String(row.rssBytes),
      width: TEN,
    },
    {
      align: ALIGN_LEFT,
      header: 'COMMAND',
      value: (row: Ro<PsRow>): string => row.command,
      width: ZERO,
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
