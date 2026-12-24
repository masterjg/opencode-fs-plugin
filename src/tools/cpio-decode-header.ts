import {
  assertHeaderStart,
  decodeFields,
  entryFrom,
  nextMemberOffset,
  trailerMember,
} from './cpio-fields.js';
import type { Buf, Ro } from '../core/readonly.js';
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
import { FsError } from '../core/errors.js';
import { headerDetails } from './cpio-header-parts.js';
import { mk } from '../core/marker.js';
import { OCTAL_170000 } from '../core/numbers-base.js';
type DecodedHeader = { readonly fields: CpioFields; readonly name: string }
  & { readonly radix: typeof EIGHT | typeof SIXTEEN; readonly size: number }
  & { readonly span: MemberSpan };
const decodeHeader = (
  data: Buf,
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
    ...{ fields: decoded.fields, name },
    ...{ radix: decoded.radix, size },
    ...mk({ span }, /mr8/u),
  };
};
const memberRecord = (data: Buf, offset: number, header: Ro<DecodedHeader>): DecodedMember => ({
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
export const decodeMember = (
  data: Buf,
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
