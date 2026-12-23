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
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';

/** Rejects a truncated header or a non-newc magic value. @param data - Archive bytes. @param offset - Header offset. */
export const assertHeaderStart = (data: DeepReadonly<Buffer>, offset: number): void => {
  if (offset + NUMBER_110 > data.length) {
    throw new FsError('Truncated cpio header.', 'archive');
  }
  if (data.subarray(offset, offset + SIX).toString('ascii') !== '070701') {
    throw new FsError('Unsupported cpio format.', 'archive');
  }
};

/**
 * Ends decoding at the trailer and rejects trailing non-zero bytes.
 *
 * @param data - Archive bytes.
 * @param end - Offset just past the trailer name.
 * @param radix - Radix used by the trailer header.
 * @returns The terminal decoded member.
 */
export const trailerMember = (
  data: DeepReadonly<Buffer>,
  end: number,
  radix: typeof EIGHT | typeof SIXTEEN,
): DecodedMember => {
  if (data.subarray(end).some((byte: number): boolean => byte !== ZERO)) {
    throw new FsError('Trailing cpio data.', 'archive');
  }
  return {
    entry: NO_VALUE,
    next: end,
    radix,
  };
};

/**
 * Validates that the next member offset advances without passing the end. Both bounds are checked before the offset is
 * returned.
 *
 * @param length - Archive length.
 * @param offset - Current member offset.
 * @param next - Proposed next offset.
 * @returns The validated next offset.
 */
export const nextMemberOffset = (length: number, offset: number, next: number): number => {
  if (next > length || next <= offset) {
    throw new FsError('Truncated cpio member.', 'archive');
  }
  return next;
};

/**
 * Builds a member record from decoded header fields.
 *
 * @param name - Member name.
 * @param fields - Decoded newc fields.
 * @param data - Archive bytes.
 * @param span - Payload location.
 * @param size - Payload length.
 * @returns The member record.
 */
export const entryFrom = (
  name: string,
  fields: CpioFields,
  data: DeepReadonly<Buffer>,
  span: MemberSpan,
  size: number,
): Entry => {
  const [
    ,
    mode,
    uid,
    gid, ,
    mtime,
  ] = fields;
  return {
    data: data.subarray(span.dataStart, span.dataStart + size),
    gid,
    mode,
    mtime,
    name,
    uid,
  };
};
