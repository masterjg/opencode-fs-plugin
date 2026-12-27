import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioFieldRecord } from './cpio-field-record.js';
import type { CpioRadix } from './cpio-radix.js';

/** Parses newc cpio field records and checks name-field bounds. */
export interface CpioFieldRecordParsing {
  readonly nameFits: (
    data: Buf,
    offset: number,
    size: number,
  ) => boolean;
  readonly parse: (
    data: Buf,
    offset: number,
    preferred?: CpioRadix,
  ) => CpioFieldRecord;
}
