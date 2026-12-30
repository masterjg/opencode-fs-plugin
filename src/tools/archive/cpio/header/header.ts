import type { Fields as CpioHeaderFields } from '@/tools/archive/cpio/header/fields.js';
import type { Span as CpioMemberSpan } from '@/tools/archive/cpio/member/span.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';

/**
 * Fully parsed cpio member header before payload extraction.
 */
export interface Header {
  readonly fields: CpioHeaderFields;
  readonly name: string;
  readonly radix: CpioRadix;
  readonly size: number;
  readonly span: CpioMemberSpan;
}
