/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import * as yauzl from 'yauzl';
import type { Buf } from '@/core/support/readonly/buf.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ZipArchiveOpening } from './zip-archive-opening.js';
import type { ZipContents } from './zip-contents.js';

/** Opens ZIP byte buffers with yauzl and normalizes archive failures. */
export class BufferZipOpener implements ZipArchiveOpening {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }

  public async open(buffer: Buf): Promise<ZipContents> {
    return await new Promise<ZipContents>((
      resolve: (value: ZipContents | PromiseLike<ZipContents>) => void,
      reject: (reason?: unknown) => void,
    ): void => {
      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true },
        (error: Error | null, file: yauzl.ZipFile): void => {
          if (error !== null) {
            reject(this.errors.from(error));
            return;
          }
          this.collectEntries(
            file,
            resolve,
            reject,
          );
        },
      );
    });
  }

  private collectEntries(
    file: yauzl.ZipFile,
    resolve: (value: ZipContents | PromiseLike<ZipContents>) => void,
    reject: (reason?: unknown) => void,
  ): void {
    const entries: yauzl.Entry[] = [];
    file.on('entry', (entry: yauzl.Entry): void => {
      entries.push(entry);
      file.readEntry();
    });
    file.on('end', (): void => {
      resolve({
        entries,
        file,
      });
    });
    file.on('error', (zipError: Error): void => {
      reject(this.errors.from(zipError));
    });
    file.readEntry();
  }
}
