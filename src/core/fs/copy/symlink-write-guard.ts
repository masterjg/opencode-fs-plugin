import type { BigIntStats, Stats } from 'node:fs';
import type { Ro } from '../../support/readonly/ro.js';

/** Guards copy destinations against writing through symbolic links. */
export interface SymlinkWriteGuard {
  readonly assertNotSymlink: (
    dest: string,
    existing: Ro<Stats | BigIntStats | undefined>,
  ) => void;
}
