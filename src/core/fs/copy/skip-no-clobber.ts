import type { BigIntStats, Stats } from 'node:fs';
import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Decides whether no-clobber mode skips an existing destination. */
export interface NoClobberSkipper {
  readonly skipNoClobber: (
    options: Ro<CopyOptions>,
    existing: Ro<Stats | BigIntStats | undefined>,
  ) => boolean;
}
