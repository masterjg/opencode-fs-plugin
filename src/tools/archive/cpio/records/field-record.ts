import type { CpioHeaderFields } from '../header/fields.js';
import type { CpioRadix } from './radix.js';

/** Parsed numeric cpio header fields and their numeric radix. */
export interface CpioFieldRecord {
  readonly fields: CpioHeaderFields;
  readonly radix: CpioRadix;
}
