import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioArchive } from './cpio-archive.js';

/** Decodes a complete newc cpio archive buffer. */
export interface CpioDecoding {
  readonly decode: (data: Buf) => CpioArchive;
}
