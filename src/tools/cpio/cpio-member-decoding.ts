import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioDecodedMember } from './cpio-decoded-member.js';
import type { CpioRadix } from './cpio-radix.js';

/** Decodes one cpio member record at an offset. */
export interface CpioMemberDecoding {
  readonly decode: (
    data: Buf,
    offset: number,
    legacyNamePadding: boolean,
    preferred?: CpioRadix,
  ) => CpioDecodedMember;
}
