import {
  EIGHT,
  NEGATIVE_EIGHT,
  NEGATIVE_SIX,
  NEGATIVE_TEN,
  NEGATIVE_TWELVE,
  NUMBER_28,
  NUMBER_34,
  NUMBER_40,
  NUMBER_48,
  NUMBER_58,
  ONE,
  SIX,
  SIXTEEN,
  SIXTY,
  TEN,
  TWELVE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { ArchiveMember } from '../core/archive-util.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_644 } from '../core/numbers-base.js';

type Member = ArchiveMember;
interface DecodedMember {
  readonly member: Member | undefined;
  readonly next: number;
}
interface MemberSpan {
  readonly dataStart: number;
  readonly size: number;
}
const MAGIC: string = '!<arch>\n';

/** Serializes members into a GNU short-name ar archive. @param members - Members to encode. @returns Archive bytes. */
export const encode = (members: DeepReadonly<readonly Member[]>): Buffer => {
  const chunks: Buffer[] = [Buffer.from(MAGIC, 'ascii')];
  for (const member of members) {
    const header: string = [
      `${member.name}/`.padEnd(SIXTEEN, ' '),
      String(member.mtime).padStart(TWELVE, ' ')
        .slice(NEGATIVE_TWELVE),
      String(member.uid).padStart(SIX, ' ')
        .slice(NEGATIVE_SIX),
      String(member.gid).padStart(SIX, ' ')
        .slice(NEGATIVE_SIX),
      member.mode.toString(EIGHT).padStart(EIGHT, ' ')
        .slice(NEGATIVE_EIGHT),
      String(member.data.length).padStart(TEN, ' ')
        .slice(NEGATIVE_TEN),
      '`\n',
    ].join('');
    chunks.push(Buffer.from(header, 'ascii'), member.data);
    if (member.data.length % TWO === ONE) {
      chunks.push(Buffer.from('\n', 'ascii'));
    }
  }
  return Buffer.concat(chunks);
};

/**
 * Parses a decimal header field, optionally treating a blank as zero.
 *
 * @param field - Raw field text.
 * @param label - Field name used in the error message.
 * @param blankDefault - Whether a blank field means zero.
 * @returns The parsed value.
 */
const decimalField = (field: string, label: string, blankDefault?: boolean): number => {
  const text: string = field.trim();
  if (text === '') {
    if (blankDefault ?? false) {
      return ZERO;
    }
    throw new FsError(`Invalid ar ${label} field.`, 'archive');
  }
  if (!(/^\d+$/u).test(text)) {
    throw new FsError(`Invalid ar ${label} field.`, 'archive');
  }
  return Number(text);
};

/** Parses an octal mode field, defaulting a blank to 0644. @param field - Raw field text. @returns The parsed mode. */
const octalField = (field: string): number => {
  const text: string = field.trim();
  if (text === '') {
    return OCTAL_644;
  }
  if (!(/^[0-7]+$/u).test(text)) {
    throw new FsError('Invalid ar mode field.', 'archive');
  }
  return Number.parseInt(text, 8);
};

/**
 * Extracts the metadata fields and payload of one member header.
 *
 * @param header - Raw 60-byte header text.
 * @param name - Trimmed member name.
 * @param data - Archive bytes.
 * @param span - Payload location.
 * @returns The member record.
 */
const memberFrom = (
  header: string,
  name: string,
  data: DeepReadonly<Buffer>,
  span: DeepReadonly<MemberSpan>,
): Member => {
  const mtime: number = decimalField(
    header.slice(SIXTEEN, NUMBER_28),
    'mtime',
    true,
  );
  const uid: number = decimalField(
    header.slice(NUMBER_28, NUMBER_34),
    'uid',
    true,
  );
  const gid: number = decimalField(
    header.slice(NUMBER_34, NUMBER_40),
    'gid',
    true,
  );
  return {
    data: data.subarray(span.dataStart, span.dataStart + span.size),
    gid,
    mode: octalField(header.slice(NUMBER_40, NUMBER_48)),
    mtime,
    name,
    uid,
  };
};

/**
 * Reads one 60-byte header and its payload span.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The member and the next header offset.
 */
const readMember = (data: DeepReadonly<Buffer>, offset: number): DecodedMember => {
  const header: string = data.subarray(offset, offset + SIXTY).toString('ascii');
  if (header.slice(NUMBER_58, SIXTY) !== '`\n') {
    throw new FsError('Corrupt ar header.', 'archive');
  }
  const name: string = header.slice(ZERO, SIXTEEN).trim()
    .replace(/\/$/u, '');
  const size: number = decimalField(header.slice(NUMBER_48, NUMBER_58), 'size');
  const dataStart: number = offset + SIXTY;
  const padding: number = size % TWO;
  const next: number = dataStart + size + padding;
  if (dataStart + size > data.length || next <= offset) {
    throw new FsError('Truncated ar member.', 'archive');
  }
  const member: Member | undefined
    = name === '' || name === '/' || name.startsWith('/')
      ? NO_VALUE
      : memberFrom(
        header,
        name,
        data,
        { dataStart, size },
      );
  return { member, next };
};

/**
 * Parses an ar archive into member records.
 *
 * @param data - Archive bytes.
 * @returns Decoded members, skipping symbol tables.
 */
export const decode = (data: DeepReadonly<Buffer>): Member[] => {
  if (data.subarray(ZERO, MAGIC.length).toString('ascii') !== MAGIC) {
    throw new FsError('Not an ar archive.', 'archive');
  }
  const members: Member[] = [];
  let offset: number = MAGIC.length;
  while (offset + SIXTY <= data.length) {
    const decoded: DecodedMember = readMember(data, offset);
    if (typeof decoded.member !== 'undefined') {
      members.push(decoded.member);
    }
    offset = decoded.next;
  }
  return members;
};
