import {
  magic0,
  magic0o100644,
  magic0o120777,
  magic1,
  magic10,
  magic12,
  magic16,
  magic2,
  magic6,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { gzip } from 'node:zlib';
import type { Member } from './archive-security-support-model.js';
import { promisify } from 'node:util';

export { encodeCpio, newcEntry } from './archive-security-support-encode-cpio.js';

/**
 * Builds an ar member header.
 *
 * @param name - Member name.
 * @param size - Size in decimal.
 * @param fields - Optional header fields.
 * @returns The header text.
 */
export const arHeader = (name: string, size: string, fields: DeepReadonly<{ mode?: string }> = {}): string => [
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
