import {
  align4,
  type Entry,
  newcFields,
} from './cpio-types.js';
import {
  EIGHT,
  NUMBER_110,
  ONE,
  SIXTEEN,
  THOUSAND,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { HEX_FFFFFFFF } from '../core/numbers-base.js';

/**
 * Encodes one newc numeric field, rejecting values the format cannot hold.
 *
 * @param value - Numeric field value.
 * @returns Eight lowercase hexadecimal digits.
 */
export const hexField = function hexField(value: number): string {
  if (!Number.isInteger(value) || value < ZERO || value > HEX_FFFFFFFF) {
    throw new FsError(`cpio field out of range: ${String(value)}`, 'invalid');
  }
  return value.toString(SIXTEEN).padStart(EIGHT, '0');
};

/**
 * Encodes one newc header from thirteen numeric fields.
 *
 * @param fields - Numeric header fields in newc order.
 * @returns The 110-byte ASCII header.
 */
const encodeHeader = function encodeHeader(fields: readonly number[]): Buffer {
  return Buffer.from(['070701', ...fields.map((value: number): string => hexField(value))].join(''), 'ascii');
};

/**
 * Allocates zero padding to the next four-byte boundary.
 * The returned buffer is always shorter than four bytes.
 *
 * @param value - Byte length to align.
 * @returns Zero-filled padding bytes.
 */
const pad4 = (value: number): Buffer => Buffer.alloc(align4(value), ZERO);

/**
 * Builds the chunks for one header, name, and payload with newc alignment.
 * Name and payload padding are both relative to the archive start.
 *
 * @param fields - Thirteen encoded header fields.
 * @param name - NUL-terminated member name.
 * @param data - Member payload.
 * @returns The member chunks.
 */
const appendNewcMember = (
  fields: DeepReadonly<number[]>,
  name: DeepReadonly<Buffer>,
  data: DeepReadonly<Buffer>,
): Buffer[] => [
  encodeHeader(fields),
  Buffer.from(name),
  pad4(NUMBER_110 + name.length),
  Buffer.from(data),
  pad4(data.length),
];

/**
 * Builds the chunks for one entry with newc alignment.
 *
 * @param entry - Member to encode.
 * @param inode - Allocated inode number.
 * @returns Member chunks in archive order.
 */
const memberChunks = (entry: DeepReadonly<Entry>, inode: number): Buffer[] => {
  const name: Buffer<ArrayBuffer> = Buffer.from(`${entry.name}\0`, 'utf8');
  const head: number[] = [
    inode,
    entry.mode,
    entry.uid,
    entry.gid,
    ONE,
    entry.mtime,
    entry.data.length,
  ];
  return appendNewcMember(
    newcFields(head, name.length),
    name,
    entry.data,
  );
};

/**
 * Builds the trailer chunks for a newc archive.
 *
 * @returns Trailer chunks.
 */
const trailerChunks = (): Buffer[] => {
  const trailer: Buffer<ArrayBuffer> = Buffer.from('TRAILER!!!\0', 'utf8');
  const trailerHead: number[] = [
    ZERO,
    ZERO,
    ZERO,
    ZERO,
    ONE,
    Math.floor(Date.now() / THOUSAND),
    ZERO,
  ];
  return appendNewcMember(
    newcFields(trailerHead, trailer.length),
    trailer,
    Buffer.alloc(ZERO),
  );
};

/**
 * Serializes members as a newc cpio archive, trailer included.
 *
 * @param entries - Members to encode, in output order.
 * @returns Archive bytes.
 */
export const encode = function encode(entries: DeepReadonly<readonly Entry[]>): Buffer {
  const chunks: Buffer[] = [];
  let inode: number = ONE;
  for (const entry of entries) {
    chunks.push(...memberChunks(entry, inode));
    inode += ONE;
  }
  chunks.push(...trailerChunks());
  return Buffer.concat(chunks);
};
