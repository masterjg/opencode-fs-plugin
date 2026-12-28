import type { PrintfValues } from './printf-values.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Expands GNU printf templates against resolved directive values. */
export interface FindPrintfTemplate {
  readonly apply: (
    stats: Ro<Stats>,
    format: string,
    values: Ro<PrintfValues>,
  ) => string;
}
