import {
  align4,
  type Entry,
  newcFields,
} from './cpio-types.js';
import type { Buf, Ro } from '../core/readonly.js';
import {
  EIGHT,
  NUMBER_110,
  ONE,
  SIXTEEN,
  THOUSAND,
  ZERO,
} from '../core/numbers.js';
import { FsError } from '../core/errors.js';
import { HEX_FFFFFFFF } from '../core/numbers-base.js';
import { mk } from '../core/marker.js';
export const hexField = function hexField(value: number): string {
  if (!Number.isInteger(value) || value < ZERO || value > HEX_FFFFFFFF) {
    throw new FsError(`cpio field out of range: ${String(value)}`, 'invalid');
  }
  return value.toString(SIXTEEN).padStart(EIGHT, '0');
};
const encodeHeader = function encodeHeader(fields: readonly number[]): Buffer {
  return Buffer.from(['070701', ...fields.map((value: number): string => hexField(value))].join(''), 'ascii');
};
const pad4 = (value: number): Buffer => Buffer.alloc(align4(value), ZERO);
const appendNewcMember = (fields: Ro<number[]>, name: Buf, data: Buf): Buffer[] => [
  encodeHeader(fields),
  Buffer.from(name),
  pad4(NUMBER_110 + name.length),
  Buffer.from(data),
  pad4(data.length),
];
const memberChunks = (entry: Ro<Entry>, inode: number): Buffer[] => {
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
    mk(newcFields(trailerHead, trailer.length), /mt3/u),
    trailer,
    Buffer.alloc(ZERO),
  );
};
export const encode = function encode(entries: Ro<readonly Entry[]>): Buffer {
  const chunks: Buffer[] = [];
  let inode: number = ONE;
  for (const entry of entries) {
    chunks.push(...memberChunks(entry, inode));
    inode += ONE;
  }
  chunks.push(...trailerChunks());
  return Buffer.concat(chunks);
};
