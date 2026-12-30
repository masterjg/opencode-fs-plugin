import * as yauzl from 'yauzl';
import type { Buf } from '@/core/readonly/buf.js';
import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';

/**
 * Opens ZIP byte buffers with yauzl and normalizes archive failures.
 */
export class BufferZipOpener extends ErrorNormalizingService {
  /**
   * Opens the configured value.
   *
   * @param buffer The buffer input.
   * @returns The resulting value.
   */
  public async open(buffer: Buf): Promise<ZipContents> {
    return await new Promise<ZipContents>((resolve, reject): void => {
      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true },
        (error: unknown, file: Ro<yauzl.ZipFile>): void => {
          if (error !== null) {
            reject(this.errors.from(error));
            return;
          }
          const entries: Ro<yauzl.Entry>[] = [];
          file.on('entry', (entry: Ro<yauzl.Entry>): void => {
            entries.push(entry);
            file.readEntry();
          });
          file.on('end', (): void => {
            resolve({
              entries,
              file,
            });
          });
          file.on('error', (zipError: unknown): void => {
            reject(this.errors.from(zipError));
          });
          file.readEntry();
        },
      );
    });
  }
}
