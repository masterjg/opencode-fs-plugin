import {
  magic0,
  magic0o100644,
  magic1,
  magic16,
  magic4,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Member } from './archive-security-support-model.js';

/**
 * Pads a byte count to the next four-byte boundary.
 *
 * @param value - Byte length.
 * @returns Padding buffer.
 */
const pad4 = (value: number): Buffer => {
  const remainder: number = value % magic4;
  const difference: number = magic4 - remainder;
  return Buffer.alloc(difference % magic4);
};

/**
 * Builds one newc cpio record.
 *
 * @param name - Member name.
 * @param fields - Numeric header fields.
 * @param data - Member data.
 * @returns The encoded record.
 */
const newcRecord = (name: string, fields: readonly number[], data: DeepReadonly<Buffer>): Buffer => {
  const nameBytes: Buffer = Buffer.from(`${name}\0`, 'utf8');
  const header: Buffer = Buffer.from(
    `070701${fields.map((value: number): string => value.toString(magic16).padStart(magic8, '0')).join('')}`,
    'ascii',
  );
  return Buffer.concat([
    header,
    nameBytes,
    pad4(header.length + nameBytes.length),
    data,
    pad4(data.length),
  ]);
};

/**
 * Builds a newc cpio entry record.
 *
 * @param name - Member name.
 * @param data - Member data.
 * @param mode - Unix mode bits.
 * @returns The encoded entry.
 */
export const newcEntry = (name: string, data: DeepReadonly<Buffer>, mode: number = magic0o100644): Buffer => newcRecord(
  name,
  [
    magic1,
    mode,
    magic0,
    magic0,
    magic1,
    magic0,
    data.length,
    magic0,
    magic0,
    magic0,
    magic0,
    name.length + magic1,
    magic0,
  ],
  data,
);

/**
 * Builds the newc cpio trailer record.
 *
 * @returns The encoded trailer.
 */
const newcTrailer = (): Buffer => newcRecord(
  'TRAILER!!!',
  [
    magic0,
    magic0,
    magic0,
    magic0,
    magic1,
    magic0,
    magic0,
    magic0,
    magic0,
    magic0,
    magic0,
    'TRAILER!!!'.length + magic1,
    magic0,
  ],
  Buffer.alloc(magic0),
);

/**
 * Encodes members into a newc cpio archive.
 *
 * @param members - Archive members.
 * @returns The encoded archive.
 */
export const encodeCpio = (members: DeepReadonly<readonly Member[]>): Buffer => {
  const records: Buffer[] = members.map((member: DeepReadonly<Member>): Buffer => newcEntry(
    member.name,
    member.data ?? Buffer.from(member.target ?? ''),
    member.mode,
  ));
  return Buffer.concat([...records, newcTrailer()]);
};

