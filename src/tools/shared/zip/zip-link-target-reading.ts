/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type * as yauzl from 'yauzl';

/** Reads and validates a ZIP symlink entry target string. */
export interface ZipLinkTargetReading {
  readonly read: (
    file: yauzl.ZipFile,
    entry: yauzl.Entry,
  ) => Promise<string>;
}
