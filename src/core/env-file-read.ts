import {
  KIBIBYTE,
  ONE,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from './errors.js';
import type { Stats } from 'node:fs';
import { TextDecoder } from 'node:util';

/** Largest configured env file the plugin reads, in bytes. */
export const MAX_ENV_FILE_BYTES: number = KIBIBYTE * KIBIBYTE;

/** The subset of `FileHandle` needed for a bounded read. */
export interface EnvFileReader {
  read: (
    buffer: DeepReadonly<Buffer>,
    offset: number,
    length: number,
    position: number,
  ) => Promise<{ bytesRead: number }>;
}

/**
 * Reads at most `maxBytes + 1` bytes, so a file that grows after `fstat`, or
 * a pseudo-file that reports a zero size, cannot make the read unbounded. One
 * extra byte distinguishes "exactly at the cap" from "over it".
 * @param handle - Reader positioned at the start of the file.
 * @param buffer - Destination buffer.
 * @param total - Bytes already read.
 * @returns The total bytes read.
 */
const readEnvChunk = async (
  handle: DeepReadonly<EnvFileReader>,
  buffer: DeepReadonly<Buffer>,
  total: number,
): Promise<number> => {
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

/**
 * Reads a configured env file's bytes with a hard size cap.
 * @param handle - Reader positioned at the start of the file.
 * @param maxBytes - Largest allowed configured size.
 * @param label - File name used in the cap error.
 * @returns The bytes read.
 */
export const readEnvFileBytes = async (
  handle: DeepReadonly<EnvFileReader>,
  maxBytes: number,
  label: string,
): Promise<Buffer> => {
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

/**
 * Validates an opened env file and decodes its bounded content as UTF-8.
 * @param handle - Open env-file handle.
 * @param label - Display name for decode errors.
 * @returns The decoded file text.
 */
export const readEnvText = async (handle: DeepReadonly<FileHandle>, label: string): Promise<string> => {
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
    /*
     * Fatal decoding rejects arbitrary binary instead of silently replacing
     * bytes, and the decoder drops a leading UTF-8 BOM.
     */
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    throw new FsError(`${label}: env file is not valid UTF-8.`, 'invalid');
  }
};
