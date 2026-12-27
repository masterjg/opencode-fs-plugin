import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Detects symbolic-link copy mode based on source stats and options. */
export interface LinkCopyDetector {
  readonly isLinkCopy: (stats: Ro<Stats>, options: Ro<CopyOptions>) => boolean;
}
