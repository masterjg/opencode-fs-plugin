import type { Span as CpioMemberSpan } from '../member/span.js';

/** Decoded cpio header member name and payload span. */
export interface Parts {
  readonly name: string;
  readonly span: CpioMemberSpan;
}
