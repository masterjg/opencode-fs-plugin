import type { Row as PsRow } from '@/tools/system/ps/row.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Column definition used to render ps table cells. */
export interface ColumnSpec {
  readonly align: 'left' | 'right';
  readonly header: string;
  readonly value: (row: Ro<PsRow>) => string;
  readonly width: number;
}
