import type { Buf, Ro } from './readonly.js';
import {
  KIBIBYTE,
  ONE,
  ZERO,
} from './numbers.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from './errors.js';
import type { Stats } from 'node:fs';
import { TextDecoder } from 'node:util';

export const MAX_ENV_FILE_BYTES: number = KIBIBYTE * KIBIBYTE;
export interface EnvFileReader {
  read: (
    buffer: Buf,
    offset: number,
    length: number,
    position: number,
  ) => Promise<{ bytesRead: number }>;
}
const readEnvChunk = async (handle: Ro<EnvFileReader>, buffer: Buf, total: number): Promise<number> => {
  if (total >= buffer.length) {
    return total;
  }
  const { bytesRead }: { bytesRead: number } = await handle.read(
    buffer,
    total,
    buffer.length - total,
    total,
  );
  if (bytesRead === ZERO) {
    return total;
  }
  return await readEnvChunk(
    handle,
    buffer,
    total + bytesRead,
  );
};
export const readEnvFileBytes = async (handle: Ro<EnvFileReader>, maxBytes: number, label: string): Promise<Buffer> => {
  const buffer: Buffer<ArrayBuffer> = Buffer.allocUnsafe(maxBytes + ONE);
  const total: number = await readEnvChunk(
    handle,
    buffer,
    ZERO,
  );
  if (total > maxBytes) {
    throw new FsError(`${label}: env file exceeds ${String(maxBytes)} bytes.`, 'invalid');
  }
  return buffer.subarray(ZERO, total);
};
export const readEnvText = async (handle: Ro<FileHandle>, label: string): Promise<string> => {
  const stats: Stats = await handle.stat();
  if (!stats.isFile()) {
    throw new FsError(`${label}: env file is not a regular file.`, 'not-file');
  }
  if (stats.size > MAX_ENV_FILE_BYTES) {
    throw new FsError(`${label}: env file exceeds ${String(MAX_ENV_FILE_BYTES)} bytes.`, 'invalid');
  }
  const data: Buffer = await readEnvFileBytes(
    handle,
    MAX_ENV_FILE_BYTES,
    label,
  );
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    throw new FsError(`${label}: env file is not valid UTF-8.`, 'invalid');
  }
};
