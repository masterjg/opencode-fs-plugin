import type { Fields as CpioHeaderFields } from '@/tools/archive/cpio/header/fields.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';

/**
 * Parsed numeric cpio header fields and their numeric radix.
 */
export interface FieldRecord {
  readonly fields: CpioHeaderFields;
  readonly radix: CpioRadix;
}
