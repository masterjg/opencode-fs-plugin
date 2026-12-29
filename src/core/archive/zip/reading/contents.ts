import type * as yauzl from 'yauzl';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Opened ZIP central-directory entries and underlying file handle. */
export interface Contents {
  readonly entries: readonly Ro<yauzl.Entry>[];
  readonly file: Ro<yauzl.ZipFile>;
}
