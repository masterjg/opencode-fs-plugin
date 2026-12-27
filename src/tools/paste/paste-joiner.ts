import type { Ro } from '@/core/support/readonly/ro.js';

/** Joins paste input tables into output rows. */
export interface PasteJoiner {
  readonly buildRows: (
    tables: Ro<string[][]>,
    delimiters: string,
    serial: boolean,
  ) => string[];
}
