import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Validates copy destination directories and inode identity. */
export interface CopyPlanValidating {
  readonly destinationDirectory: (full: string, sourceCount: number) => Promise<boolean>;
  readonly sameInode: (
    stats: Ro<Stats>,
    dev: number,
    ino: number,
  ) => boolean;
}
