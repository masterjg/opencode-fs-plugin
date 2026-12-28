import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Encodes cpio members into a newc archive buffer. */
export interface CpioEncoding {
  readonly encode: (
    entries: Ro<readonly ArchiveMember[]>,
    now?: number,
  ) => Buffer;
}
