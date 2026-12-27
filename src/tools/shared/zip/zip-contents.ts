import type * as yauzl from 'yauzl';

/** Opened ZIP central-directory entries and underlying file handle. */
export interface ZipContents {
  readonly entries: readonly yauzl.Entry[];
  readonly file: yauzl.ZipFile;
}
