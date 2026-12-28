import type { DistinctFileGuard } from './distinct-file-guard.js';
import type { ExistingSkipPolicy } from './existing-skip-policy.js';
import type { LinkCopyDetector } from './link-copy-detector.js';
import type { NoClobberSkipper } from './no-clobber-skipper.js';
import type { SymlinkWriteGuard } from './symlink-write-guard.js';

/** Combined copy target guard and skip policy. */
export interface CopyPolicy
  extends DistinctFileGuard, ExistingSkipPolicy, LinkCopyDetector, NoClobberSkipper, SymlinkWriteGuard {}
