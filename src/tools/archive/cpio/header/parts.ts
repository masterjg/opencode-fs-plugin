import type { Span as CpioMemberSpan } from '@/tools/archive/cpio/member/span.js';

/**
 * Decoded cpio header member name and payload span.
 */
export interface Parts {
  readonly name: string;
  readonly span: CpioMemberSpan;
}
