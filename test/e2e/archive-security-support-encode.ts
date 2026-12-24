import type { DeepReadonly } from '../../src/core/readonly.js';
import { gzip } from 'node:zlib';
import { mv } from '../magic-numbers.js';
import { promisify } from 'node:util';

export { encodeCpio, newcEntry } from './archive-security-support-encode-cpio.js';

/** Builds an ar member header. */
export const arHeader = (name: string, size: string, fields: DeepReadonly<{ mode?: string }> = {}): string => [
  `${name}/`.padEnd(mv('magic16'), ' '),
  '0'.padStart(mv('magic12'), ' '),
  '0'.padStart(mv('magic6'), ' '),
  '0'.padStart(mv('magic6'), ' '),
  (fields.mode ?? '100644').padStart(mv('magic8'), ' '),
  size.padStart(mv('magic10'), ' '),
  '`\n',
].join('');

/** Builds a minimal ar archive with one member. */
export const arArchive = (name: string, data: DeepReadonly<Buffer>): Buffer => {
  const chunks: Buffer[] = [
    Buffer.from('!<arch>\n', 'ascii'),
    Buffer.from(arHeader(name, String(data.length)), 'ascii'),
    data,
  ];
  if (data.length % mv('magic2') === mv('magic1')) {
    chunks.push(Buffer.from('\n', 'ascii'));
  }
  const joined: Buffer = Buffer.concat(chunks);
  return joined;
};

/** Produces a failing or empty async stream. */
export const failingStream = async function *failingStream(fail: boolean = false): AsyncGenerator<Buffer> {
  await Promise.resolve();
  if (fail) {
    throw new Error('stream failed');
  }
  yield Buffer.alloc(mv('magic0'));
};

/** Produces a two-chunk async stream. */
export const streamOutput = async function *streamOutput(): AsyncGenerator<Buffer> {
  await Promise.resolve();
  yield Buffer.from('a');
  yield Buffer.from('b');
};

/** Compresses UTF-8 text as gzip. */
export const gzipText = async (text: string): Promise<Buffer> => await promisify(gzip)(Buffer.from(text, 'utf8'));
