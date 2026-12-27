import type { CpioMember } from './cpio-member.js';
import type { CpioRadix } from './cpio-radix.js';

/** One decoded cpio member record with next offset and radix. */
export interface CpioDecodedMember {
  readonly entry: CpioMember | undefined;
  readonly next: number;
  readonly radix: CpioRadix;
}
