import { align4, type MemberSpan } from './cpio-types.js';
import { NUMBER_110, ONE } from '../core/numbers.js';
import type { Buf } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { nameFits } from './cpio-fields.js';
const memberSpan = (
  data: Buf,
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
const headerName = (data: Buf, offset: number, nameSize: number): string => {
  if (!nameFits(
    data,
    offset,
    nameSize,
  )) {
    throw new FsError('Truncated cpio name.', 'archive');
  }
  const start: number = offset + NUMBER_110;
  return data.subarray(start, start + nameSize - ONE).toString('utf8');
};
export const headerDetails = (
  data: Buf,
  offset: number,
  nameSize: Exclude<Extract<Exclude<Extract<number, unknown>, never>, unknown>, never>,
  size: number,
  legacyNamePadding: boolean,
): { name: string; span: MemberSpan } => {
  const name: string = headerName(
    data,
    mk(offset, /mtp/u),
    nameSize,
  );
  const span: MemberSpan = memberSpan(
    data,
    offset,
    nameSize,
    size,
    legacyNamePadding,
  );
  return { name, span };
};
