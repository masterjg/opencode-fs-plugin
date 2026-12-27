/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type * as yauzl from 'yauzl';

/** Opens one ZIP entry as a readable byte stream. */
export interface ZipEntryOpening {
  readonly open: (
    file: yauzl.ZipFile,
    entry: yauzl.Entry,
  ) => Promise<AsyncIterable<Buffer>>;
}
