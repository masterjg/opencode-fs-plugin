import type { Ro } from '@/core/support/readonly/ro.js';

/** Encodes one cpio newc header from its numeric fields. */
export interface CpioHeaderEncoding {
  readonly encode: (fields: Ro<readonly number[]>) => Buffer;
}
