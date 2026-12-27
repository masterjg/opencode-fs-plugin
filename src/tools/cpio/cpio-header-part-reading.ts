import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioHeaderParts } from './cpio-header-parts.js';

/** Reads cpio header member names and payload spans. */
export interface CpioHeaderPartReading {
  readonly read: (
    data: Buf,
    offset: number,
    nameSize: number,
    size: number,
    legacyNamePadding: boolean,
  ) => CpioHeaderParts;
}
