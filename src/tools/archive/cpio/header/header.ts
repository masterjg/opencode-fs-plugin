import type { Fields as CpioHeaderFields } from './fields.js';
import type { Span as CpioMemberSpan } from '../member/span.js';
import type { Radix as CpioRadix } from '../records/radix.js';

/** Fully parsed cpio member header before payload extraction. */
export interface Header {
  readonly fields: CpioHeaderFields;
  readonly name: string;
  readonly radix: CpioRadix;
  readonly size: number;
  readonly span: CpioMemberSpan;
}
