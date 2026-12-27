import type { ArMember } from './ar-member.js';
import type { Buf } from '@/core/support/readonly/buf.js';

/** Decodes all member records from a Unix ar archive buffer. */
export interface ArMemberDecoding {
  readonly decode: (data: Buf) => ArMember[];
}
