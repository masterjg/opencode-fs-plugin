import {
  assertHeaderStart,
  decodeFields,
  entryFrom,
  nextMemberOffset,
  trailerMember,
} from './cpio-fields.js';
import type {
  CpioFields,
  DecodedMember,
  MemberSpan,
} from './cpio-types.js';
import {
  type EIGHT,
  ELEVEN,
  ONE,
  SIX,
  type SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { headerDetails } from './cpio-header-parts.js';
import { OCTAL_170000 } from '../core/numbers-base.js';

interface DecodedHeader {
  readonly fields: CpioFields;
  readonly name: string;
  readonly radix: typeof EIGHT | typeof SIXTEEN;
  readonly size: number;
  readonly span: MemberSpan;
}

/**
 * Decodes one member header, payload span, and next offset.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @param preferred - Radix fixed by an earlier member, when known.
 * @returns The decoded header.
 */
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
  const size: number = decoded.fields[SIX];
  const nameSize: number = decoded.fields[ELEVEN];
  const { name, span } = headerDetails(
    data,
    offset,
    nameSize,
    size,
    legacyNamePadding,
  );
  return {
    fields: decoded.fields,
    name,
    radix: decoded.radix,
    size,
    span,
  };
};

/**
 * Builds one decoded member record.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param header - Decoded header.
 * @returns The decoded member.
 */
const memberRecord = (
  data: DeepReadonly<Buffer>,
  offset: number,
  header: DeepReadonly<DecodedHeader>,
): DecodedMember => ({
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
    header.span.dataStart + header.size + header.span.dataPadding,
  ),
  radix: header.radix,
});

/**
 * Decodes one member header, payload span, and next offset.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @param preferred - Radix fixed by an earlier member, when known.
 * @returns The decoded member.
 */
export const decodeMember = (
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
  const end: number = header.span.dataStart + header.size + header.span.dataPadding;
  if (header.name === 'TRAILER!!!') {
    return trailerMember(
      data,
      end,
      header.radix,
    );
  }
  if (bitwiseAnd(header.fields[ONE], OCTAL_170000) === ZERO) {
    throw new FsError('Invalid cpio mode field.', 'archive');
  }
  return memberRecord(
    data,
    offset,
    header,
  );
};
