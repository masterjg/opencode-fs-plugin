import * as yauzl from 'yauzl';
import { fromErrno, FsError } from '../core/errors.js';
import { assertSafeLinkTarget } from '../core/safe-output.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Readable } from 'node:stream';

export interface ZipContents {
  readonly entries: readonly DeepReadonly<yauzl.Entry>[];
  readonly file: DeepReadonly<yauzl.ZipFile>;
}

const collectZipEntries = function collectZipEntries(
  file: DeepReadonly<yauzl.ZipFile>,
  reject: (reason?: unknown) => void,
  resolve: (value: DeepReadonly<ZipContents | PromiseLike<ZipContents>>) => void,
): void {
  const entries: DeepReadonly<yauzl.Entry>[] = [];
  file.on('entry', (entry: DeepReadonly<yauzl.Entry>): void => {
    entries.push(entry);
    file.readEntry();
  });
  file.on('end', (): void => {
    resolve({ entries, file });
  });
  file.on('error', (zipError: DeepReadonly<Error>): void => {
    reject(fromErrno(zipError));
  });
  file.readEntry();
};

/**
 * Opens a ZIP buffer and reads all central-directory entries.
 *
 * @param buffer - ZIP archive bytes. @returns The open file and its entries.
 */
export const openZip = async function openZip(buffer: DeepReadonly<Buffer>): Promise<ZipContents> {
  return await new Promise(
    (
      resolve: (value: DeepReadonly<ZipContents | PromiseLike<ZipContents>>) => void,
      reject: (reason?: unknown) => void,
    ): void => {
      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true },
        (error: DeepReadonly<Error | null>, file: DeepReadonly<yauzl.ZipFile>): void => {
          if (error !== null) {
            reject(fromErrno(error));
            return;
          }
          collectZipEntries(
            file,
            reject,
            resolve,
          );
        },
      );
    },
  );
};

/**
 * Opens the decompressed byte stream for one ZIP entry.
 *
 * @param file - Open ZIP file. @param entry - Entry to read. @returns The entry payload stream.
 */
export const openEntry = async function openEntry(
  file: DeepReadonly<yauzl.ZipFile>,
  entry: DeepReadonly<yauzl.Entry>,
): Promise<AsyncIterable<Buffer>> {
  if (!(entry instanceof yauzl.Entry)) {
    throw new FsError('Invalid ZIP entry.', 'archive');
  }
  return await new Promise(
    (
      resolve: (value: DeepReadonly<AsyncIterable<Buffer> | PromiseLike<AsyncIterable<Buffer>>>) => void,
      reject: (reason?: unknown) => void,
    ): void => {
      file.openReadStream(entry, (error: DeepReadonly<Error | null>, stream: DeepReadonly<Readable>): void => {
        if (error === null) {
          resolve(stream);
        } else {
          reject(fromErrno(error));
        }
      });
    },
  );
};

/**
 * Reads and validates the target stored in a symlink entry.
 *
 * @param file - Open ZIP file. @param entry - Symlink entry. @returns The validated link target.
 */
export const readLinkname = async (
  file: DeepReadonly<yauzl.ZipFile>,
  entry: DeepReadonly<yauzl.Entry>,
): Promise<string> => {
  const linkname: string = (await collect(await openEntry(file, entry))).toString('utf8');
  assertSafeLinkTarget(linkname);
  return linkname;
};
