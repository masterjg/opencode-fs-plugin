import type { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import type { TextReader as EnvFileTextReader } from '@/core/environment/env-file/text-reader.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '@/core/errors/fs-error.js';
import { MAX_ENV_FILE_BYTES } from '@/core/environment/env-file/max-env-file-bytes.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import { TextDecoder } from 'node:util';

/**
 * Reads regular env files with size checks and strict UTF-8 decoding.
 */
export class BoundedEnvFileTextReader implements EnvFileTextReader {
  private readonly bytesReader: BoundedEnvFileBytesReader;

  /**
   * Creates the bounded env file text reader instance.
   *
   * @param bytesReader The bytes reader input.
   */
  public constructor(bytesReader: BoundedEnvFileBytesReader) {
    this.bytesReader = bytesReader;
  }

  /**
   * Reads the configured value.
   *
   * @param handle The handle input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async read(handle: Ro<FileHandle>, label: string): Promise<string> {
    const stats: Stats = await handle.stat();
    if (!stats.isFile()) {
      throw new FsError(`${label}: env file is not a regular file.`, 'not-file');
    }
    if (stats.size > MAX_ENV_FILE_BYTES) {
      throw new FsError(
        `${label}: env file exceeds ${String(MAX_ENV_FILE_BYTES)} bytes.`,
        'invalid',
      );
    }
    const data: Buffer = await this.bytesReader.read(
      handle,
      MAX_ENV_FILE_BYTES,
      label,
    );
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      throw new FsError(`${label}: env file is not valid UTF-8.`, 'invalid');
    }
  }
}
