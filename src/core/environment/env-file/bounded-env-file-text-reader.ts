import type { BoundedEnvFileBytesReader } from './bounded-env-file-bytes-reader.js';
import type { TextReader as EnvFileTextReader } from './text-reader.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '../../support/errors/fs-error.js';
import { MAX_ENV_FILE_BYTES } from './max-env-file-bytes.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';
import { TextDecoder } from 'node:util';

/** Reads regular env files with size checks and strict UTF-8 decoding. */
export class BoundedEnvFileTextReader implements EnvFileTextReader {
  private readonly bytesReader: BoundedEnvFileBytesReader;

  public constructor(bytesReader: BoundedEnvFileBytesReader) {
    this.bytesReader = bytesReader;
  }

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
