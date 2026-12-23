import {
  align4,
  type CpioFields,
  type DecodedMember,
  type Entry,
  type MemberSpan,
} from './cpio-types.js';
import {
  assertHeaderStart,
  decodeFields,
  entryFrom,
  nameFits,
  nextMemberOffset,
  trailerMember,
} from './cpio-fields.js';
import {
  type EIGHT,
  ELEVEN,
  NUMBER_110,
  ONE,
  SIX,
  type SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { OCTAL_170000 } from '../core/numbers-base.js';

/**
 * Computes the payload location and its trailing alignment padding.
 * It also validates that the payload fits inside the archive.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param nameSize - Encoded name length.
 * @param size - Payload length.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @returns The payload span.
 */
const memberSpan = (
  data: DeepReadonly<Buffer>,
  offset: number,
  nameSize: number,
  size: number,
  legacyNamePadding: boolean,
): MemberSpan => {
  const nameStart: number = offset + NUMBER_110;
  const namePadding: number = legacyNamePadding ? align4(nameSize) : align4(nameStart + nameSize);
  const dataStart: number = nameStart + nameSize + namePadding;
  if (dataStart > data.length || dataStart + size > data.length) {
    throw new FsError('Truncated cpio member.', 'archive');
  }
  const dataPadding: number = legacyNamePadding ? align4(size) : align4(dataStart + size);
  return { dataPadding, dataStart };
};

/**
 * Decodes one member header, payload span, and next offset.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @param preferred - Radix fixed by an earlier member, when known.
 * @returns The decoded member.
 */
interface DecodedHeader {
  readonly end: number;
  readonly fields: CpioFields;
  readonly mode: number;
  readonly name: string;
  readonly radix: typeof EIGHT | typeof SIXTEEN;
  readonly size: number;
  readonly span: MemberSpan;
}

const decodeHeader = (
  data: DeepReadonly<Buffer>,
  offset: number,
  legacyNamePadding: boolean,
  preferred: typeof EIGHT | typeof SIXTEEN | undefined,
): DecodedHeader => {
  assertHeaderStart(data, offset);
  const decoded: { fields: CpioFields; radix: typeof EIGHT | typeof SIXTEEN } = decodeFields(
    data,
    offset,
    preferred,
  );
  const fields: CpioFields = decoded.fields;
  const size: number = fields[SIX];
  const nameSize: number = fields[ELEVEN];
  const nameStart: number = offset + NUMBER_110;
  if (!nameFits(
    data,
    offset,
    nameSize,
  )) {
    throw new FsError('Truncated cpio name.', 'archive');
  }
  const name: string = data.subarray(nameStart, nameStart + nameSize - ONE).toString('utf8');
  const span: MemberSpan = memberSpan(
    data,
    offset,
    nameSize,
    size,
    legacyNamePadding,
  );
  return {
    end: span.dataStart + size + span.dataPadding,
    fields,
    mode: fields[ONE],
    name,
    radix: decoded.radix,
    size,
    span,
  };
};

const decodeMember = (
  data: DeepReadonly<Buffer>,
  offset: number,
  legacyNamePadding: boolean,
  preferred?: typeof EIGHT | typeof SIXTEEN,
): DecodedMember => {
  const header: DecodedHeader = decodeHeader(
    data,
    offset,
    legacyNamePadding,
    preferred,
  );
  if (header.name === 'TRAILER!!!') {
    return trailerMember(
      data,
      header.end,
      header.radix,
    );
  }
  if (bitwiseAnd(header.mode, OCTAL_170000) === ZERO) {
    throw new FsError('Invalid cpio mode field.', 'archive');
  }
  return {
    entry: entryFrom(
      header.name,
      header.fields,
      data,
      header.span,
      header.size,
    ),
    next: nextMemberOffset(
      data.length,
      offset,
      header.end,
    ),
    radix: header.radix,
  };
};

/**
 * Decodes members with one name-padding convention.
 *
 * @param data - Archive bytes.
 * @param legacyNamePadding - Whether to pad names relative to their own length.
 * @returns Decoded members.
 */
const decodeWithPadding = (data: DeepReadonly<Buffer>, legacyNamePadding: boolean): Entry[] => {
  const entries: Entry[] = [];
  let offset: number = 0;
  let radix: typeof EIGHT | typeof SIXTEEN | undefined;
  for (;;) {
    const decoded: DecodedMember = decodeMember(
      data,
      offset,
      legacyNamePadding,
      radix,
    );
    radix ??= decoded.radix;
    const entry: Entry | undefined = decoded.entry;
    if (typeof entry === 'undefined') {
      return entries;
    }
    entries.push(entry);
    offset = decoded.next;
  }
};

/**
 * Parses a newc archive, retrying the legacy octal field layout when the first
 * pass fails.
 *
 * @param data - Archive bytes.
 * @returns Decoded members.
 */
export const decode = (data: DeepReadonly<Buffer>): Entry[] => {
  let firstError: unknown;
  try {
    return decodeWithPadding(data, false);
  } catch (error: unknown) {
    firstError = error;
  }
  try {
    return decodeWithPadding(data, true);
  } catch {
    throw firstError;
  }
};
