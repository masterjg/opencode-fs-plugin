import type { Buf } from '@/core/support/readonly/buf.js';

/** Formats a byte slice as od dump lines. */
export interface OdDumper {
  readonly format: (
    slice: Buf,
    offset: number,
    width: number,
  ) => string[];
}
