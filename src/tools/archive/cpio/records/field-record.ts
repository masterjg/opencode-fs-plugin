import type { Fields as CpioHeaderFields } from '../header/fields.js';
import type { Radix as CpioRadix } from './radix.js';

/** Parsed numeric cpio header fields and their numeric radix. */
export interface FieldRecord {
  readonly fields: CpioHeaderFields;
  readonly radix: CpioRadix;
}
