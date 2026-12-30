import * as yauzl from 'yauzl';
import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Opens one ZIP entry stream with validation and stable error mapping.
 */
export class ValidateZipEntryOpener extends ErrorNormalizingService {
  /**
   * Opens the configured value.
   *
   * @param file The file input.
   * @param entry The entry input.
   * @returns The resulting value.
   */
  public async open(
    file: Ro<yauzl.ZipFile>,
    entry: Ro<yauzl.Entry>,
  ): Promise<AsyncIterable<Buffer>> {
    if (!(entry instanceof yauzl.Entry)) {
      throw new FsError('Invalid ZIP entry.', 'archive');
    }
    const raw: yauzl.Entry = new yauzl.Entry();
    Object.assign(raw, entry);
    return await new Promise<AsyncIterable<Buffer>>((resolve, reject): void => {
      file.openReadStream(raw, (
        error: unknown,
        stream: Ro<AsyncIterable<Buffer>>,
      ): void => {
        if (error === null) {
          resolve(stream);
        } else {
          reject(this.errors.from(error));
        }
      });
    });
  }
}
