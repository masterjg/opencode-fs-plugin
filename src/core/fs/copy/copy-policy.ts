import type { DistinctFileGuard } from './assert-distinct-files.js';
import type { ExistingSkipPolicy } from './should-skip-existing.js';
import type { LinkCopyDetector } from './is-link-copy.js';
import type { NoClobberSkipper } from './skip-no-clobber.js';
import type { SymlinkWriteGuard } from './assert-not-symlink.js';

/** Combined copy target guard and skip policy. */
export interface CopyPolicy
  extends DistinctFileGuard, ExistingSkipPolicy, LinkCopyDetector, NoClobberSkipper, SymlinkWriteGuard {}
