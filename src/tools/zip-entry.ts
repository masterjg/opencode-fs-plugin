import * as yauzl from 'yauzl';
import type { Buf, Ro } from '../core/readonly.js';
import { fromErrno, FsError } from '../core/errors.js';
import { assertSafeLinkTarget } from '../core/safe-output.js';
import { collect } from '../core/stream.js';
import type { Readable } from 'node:stream';
export interface ZipContents {
  readonly entries: readonly Ro<yauzl.Entry>[];
  readonly file: Ro<yauzl.ZipFile>;
}
const collectZipEntries = function collectZipEntries(
  file: Ro<yauzl.ZipFile>,
  reject: (reason?: unknown) => void,
  resolve: (value: Ro<ZipContents | PromiseLike<ZipContents>>) => void,
): void {
  const entries: Ro<yauzl.Entry>[] = [];
  file.on('entry', (entry: Ro<yauzl.Entry>): void => {
    entries.push(entry);
    file.readEntry();
  });
  file.on('end', (): void => {
    resolve({ entries, file });
  });
  file.on('error', (zipError: Ro<Error>): void => {
    reject(fromErrno(zipError));
  });
  file.readEntry();
};
export const openZip = async function openZip(buffer: Buf): Promise<ZipContents> {
  return await new Promise(
    (
      resolve: (value: Ro<ZipContents | PromiseLike<ZipContents>>) => void,
      reject: (reason?: unknown) => void,
    ): Extract<void, unknown> => {
      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true },
        (error: Ro<Error | null>, file: Ro<yauzl.ZipFile>): void => {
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
export const openEntry = async function openEntry(
  file: Ro<yauzl.ZipFile>,
  entry: Ro<yauzl.Entry>,
): Promise<AsyncIterable<Buffer>> {
  if (!(entry instanceof yauzl.Entry)) {
    throw new FsError('Invalid ZIP entry.', 'archive');
  }
  return await new Promise(
    (
      resolve: (value: Ro<AsyncIterable<Buffer> | PromiseLike<AsyncIterable<Buffer>>>) => void,
      reject: (reason?: unknown) => void,
    ): void => {
      file.openReadStream(entry, (error: Ro<Error | null>, stream: Ro<Readable>): void => {
        if (error === null) {
          resolve(stream);
        } else {
          reject(fromErrno(error));
        }
      });
    },
  );
};
export const readLinkname = async (file: Ro<yauzl.ZipFile>, entry: Ro<yauzl.Entry>): Promise<string> => {
  const linkname: string = (await collect(await openEntry(file, entry))).toString('utf8');
  assertSafeLinkTarget(linkname);
  return linkname;
};
