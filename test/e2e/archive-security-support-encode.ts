import {
  magic0,
  magic0o100644,
  magic0o120777,
  magic1,
  magic10,
  magic12,
  magic16,
  magic2,
  magic4,
  magic6,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { gzip } from 'node:zlib';
import type { Member } from './archive-security-support-model.js';
import { promisify } from 'node:util';

/**
 * Pads a byte count to the next four-byte boundary.
 *
 * @param value - Byte length.
 * @returns Padding buffer.
 */
const pad4 = (value: number): Buffer => Buffer.alloc((magic4 - (value % magic4)) % magic4);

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
export const newcEntry = (name: string, data: DeepReadonly<Buffer>, mode: number = magic0o100644): Buffer =>
  newcRecord(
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
const newcTrailer = (): Buffer =>
  newcRecord(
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
  const records: Buffer[] = members.map((member: DeepReadonly<Member>): Buffer =>
    newcEntry(
      member.name,
      member.data ?? Buffer.from(member.target ?? ''),
      member.mode,
    ));
  return Buffer.concat([...records, newcTrailer()]);
};

/**
 * Builds an ar member header.
 *
 * @param name - Member name.
 * @param size - Size in decimal.
 * @param fields - Optional header fields.
 * @returns The header text.
 */
export const arHeader = (name: string, size: string, fields: DeepReadonly<{ mode?: string }> = {}): string =>
  [
    `${name}/`.padEnd(magic16, ' '),
    '0'.padStart(magic12, ' '),
    '0'.padStart(magic6, ' '),
    '0'.padStart(magic6, ' '),
    (fields.mode ?? '100644').padStart(magic8, ' '),
    size.padStart(magic10, ' '),
    '`\n',
  ].join('');

/**
 * Builds a minimal ar archive with one member.
 *
 * @param name - Member name.
 * @param data - Member data.
 * @returns The archive bytes.
 */
export const arArchive = (name: string, data: DeepReadonly<Buffer>): Buffer => {
  const chunks: Buffer[] = [
    Buffer.from('!<arch>\n', 'ascii'),
    Buffer.from(arHeader(name, String(data.length)), 'ascii'),
    data,
  ];
  if (data.length % magic2 === magic1) {
    chunks.push(Buffer.from('\n', 'ascii'));
  }
  return Buffer.concat(chunks);
};

/**
 * Replaces a slice of a buffer.
 *
 * @param base - Source buffer.
 * @param offset - Byte offset.
 * @param value - Replacement text.
 * @returns The patched copy.
 */
export const patched = (base: DeepReadonly<Buffer>, offset: number, value: string): Buffer => {
  const copy: Buffer = Buffer.from(base);
  copy.write(
    value,
    offset,
    'ascii',
  );
  return copy;
};

/**
 * Builds the members shared by symlink-sensitive archive tests.
 *
 * @param prefix - Optional directory prefix.
 * @returns The archive members.
 */
export const symlinkMembers = (prefix: string): Member[] => {
  const base: string = prefix === '' ? '' : `${prefix}/`;
  return [
    {
      mode: magic0o120777,
      name: `${base}link`,
      target: 'sub',
    },
    {
      data: Buffer.from('pwned'),
      mode: magic0o100644,
      name: `${base}link/file`,
    },
  ];
};

/**
 * Produces a failing or empty async stream.
 *
 * @param fail - Whether to fail before yielding.
 * @returns The stream.
 */
export const failingStream = async function *failingStream(fail: boolean): AsyncGenerator<Buffer> {
  await Promise.resolve();
  if (fail) {
    throw new Error('stream failed');
  }
  yield Buffer.alloc(magic0);
};

/**
 * Produces a two-chunk async stream.
 *
 * @returns The stream.
 */
export const streamOutput = async function *streamOutput(): AsyncGenerator<Buffer> {
  await Promise.resolve();
  yield Buffer.from('a');
  yield Buffer.from('b');
};

/**
 * Compresses UTF-8 text as gzip.
 *
 * @param text - Source text.
 * @returns Gzip bytes.
 */
export const gzipText = async (text: string): Promise<Buffer> => await promisify(gzip)(Buffer.from(text, 'utf8'));
