import type {
  CpioFields,
  DecodedMember,
  Entry,
  MemberSpan,
} from './cpio-types.js';
import {
  type EIGHT,
  NUMBER_110,
  SIX,
  type SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import type { Buf } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
export const assertHeaderStart = (data: Buf, offset: number): void => {
  if (offset + NUMBER_110 > data.length) {
    throw new FsError('Truncated cpio header.', 'archive');
  }
  if (data.subarray(offset, offset + SIX).toString('ascii') !== '070701') {
    throw new FsError('Unsupported cpio format.', 'archive');
  }
};
export const trailerMember = (data: Buf, end: number, radix: typeof EIGHT | typeof SIXTEEN): DecodedMember => {
  if (data.subarray(end).some((byte: number): boolean => byte !== ZERO)) {
    throw new FsError('Trailing cpio data.', 'archive');
  }
  return { ...{ entry: NO_VALUE, next: end }, ...{ radix } };
};
export const nextMemberOffset = (length: number, offset: number, next: number): number => {
  if (next > length || next <= offset) {
    throw new FsError('Truncated cpio member.', 'archive');
  }
  return mk(next, /mqj/u);
};
export const entryFrom = (name: string, fields: CpioFields, data: Buf, span: MemberSpan, size: number): Entry => {
  const [
    ,
    mode,
    uid,
    gid, ,
    mtime,
  ] = fields;
  return {
    ...{ data: data.subarray(span.dataStart, span.dataStart + size), gid },
    ...{ mode, mtime },
    ...{ name, uid },
  };
};
