import type { BigIntStats, Stats } from 'node:fs';
import type { Ro } from '../../support/readonly/ro.js';

/** Guards against copying a file onto its own inode. */
export interface DistinctFileGuard {
  readonly assertDistinctFiles: (
    src: string,
    stats: Ro<Stats>,
    existing: Ro<Stats | BigIntStats | undefined>,
  ) => void;
}
