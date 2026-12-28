import type * as yauzl from 'yauzl';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Reads and validates a ZIP symlink entry target string. */
export interface ZipLinkTargetReading {
  readonly read: (
    file: Ro<yauzl.ZipFile>,
    entry: Ro<yauzl.Entry>,
  ) => Promise<string>;
}
