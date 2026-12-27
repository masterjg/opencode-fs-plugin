import type { Buf } from '@/core/support/readonly/buf.js';
import type { ZipContents } from './zip-contents.js';

/** Opens ZIP bytes into central-directory entries and a file handle. */
export interface ZipArchiveOpening {
  readonly open: (buffer: Buf) => Promise<ZipContents>;
}
