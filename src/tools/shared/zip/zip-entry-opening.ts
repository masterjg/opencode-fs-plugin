import type * as yauzl from 'yauzl';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Opens one ZIP entry as a readable byte stream. */
export interface ZipEntryOpening {
  readonly open: (
    file: Ro<yauzl.ZipFile>,
    entry: Ro<yauzl.Entry>,
  ) => Promise<AsyncIterable<Buffer>>;
}
