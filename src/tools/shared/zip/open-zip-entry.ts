/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import * as yauzl from 'yauzl';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ZipEntryOpening } from './zip-entry-opening.js';

/** Opens one ZIP entry stream with validation and stable error mapping. */
export class ValidateZipEntryOpener implements ZipEntryOpening {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }

  public async open(
    file: yauzl.ZipFile,
    entry: yauzl.Entry,
  ): Promise<AsyncIterable<Buffer>> {
    if (!(entry instanceof yauzl.Entry)) {
      throw new FsError('Invalid ZIP entry.', 'archive');
    }
    return await new Promise<AsyncIterable<Buffer>>((
      resolve: (value: AsyncIterable<Buffer> | PromiseLike<AsyncIterable<Buffer>>) => void,
      reject: (reason?: unknown) => void,
    ): void => {
      file.openReadStream(entry, (error: Error | null, stream): void => {
        if (error === null) {
          resolve(stream);
        } else {
          reject(this.errors.from(error));
        }
      });
    });
  }
}
