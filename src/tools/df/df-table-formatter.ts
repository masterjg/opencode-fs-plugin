import type { DfInput } from '@/tools/df/df-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatsFs } from 'node:fs';

/** Formats df headers and filesystem rows. */
export interface DfTableFormatter {
  readonly header: (input: Ro<DfInput>) => string;
  readonly row: (
    requested: string,
    stats: Ro<StatsFs>,
    input: Ro<DfInput>,
  ) => string;
}
