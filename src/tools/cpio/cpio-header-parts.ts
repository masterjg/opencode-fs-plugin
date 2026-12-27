import type { CpioMemberSpan } from './cpio-member-span.js';

/** Decoded cpio header member name and payload span. */
export interface CpioHeaderParts {
  readonly name: string;
  readonly span: CpioMemberSpan;
}
