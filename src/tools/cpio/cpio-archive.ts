import type { CpioMember } from './cpio-member.js';

/** Decoded newc cpio archive entries. */
export interface CpioArchive {
  readonly entries: readonly CpioMember[];
}
