import { align4, type MemberSpan } from './cpio-types.js';
import { NUMBER_110, ONE } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { nameFits } from './cpio-fields.js';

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
 * Reads and validates a member name.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param nameSize - Encoded name length.
 * @returns The member name.
 */
const headerName = (data: DeepReadonly<Buffer>, offset: number, nameSize: number): string => {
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

/**
 * Reads a member name and its payload span.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param nameSize - Encoded name length.
 * @param size - Payload length.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @returns The member name and payload span.
 */
export const headerDetails = (
  data: DeepReadonly<Buffer>,
  offset: number,
  nameSize: number,
  size: number,
  legacyNamePadding: boolean,
): { name: string; span: MemberSpan } => {
  const name: string = headerName(
    data,
    offset,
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
