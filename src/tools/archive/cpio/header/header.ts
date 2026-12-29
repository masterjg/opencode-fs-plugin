import type { CpioHeaderFields } from './fields.js';
import type { CpioMemberSpan } from '../member/span.js';
import type { CpioRadix } from '../records/radix.js';

/** Fully parsed cpio member header before payload extraction. */
export interface CpioHeader {
  readonly fields: CpioHeaderFields;
  readonly name: string;
  readonly radix: CpioRadix;
  readonly size: number;
  readonly span: CpioMemberSpan;
}
