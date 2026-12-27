import type { CpioHeaderFields } from './cpio-header-fields.js';
import type { CpioMemberSpan } from './cpio-member-span.js';
import type { CpioRadix } from './cpio-radix.js';

/** Fully parsed cpio member header before payload extraction. */
export interface CpioHeader {
  readonly fields: CpioHeaderFields;
  readonly name: string;
  readonly radix: CpioRadix;
  readonly size: number;
  readonly span: CpioMemberSpan;
}
