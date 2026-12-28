import * as yauzl from 'yauzl';
import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ZipEntryOpening } from './zip-entry-opening.js';

/** Opens one ZIP entry stream with validation and stable error mapping. */
export class ValidateZipEntryOpener extends ErrorNormalizingService implements ZipEntryOpening {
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
