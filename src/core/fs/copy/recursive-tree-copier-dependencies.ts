import type { AbortSignalChecking } from '../../runtime/abort/abort-signal-checking.js';
import type { CopyLimiter } from './copy-limiter.js';
import type { CopyPolicy } from './copy-policy.js';
import type { DirectoryCopier } from './directory-copier.js';
import type { FileCopier } from './file-copier.js';
import type { LinkCopier } from './link-copier.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SourceStatsReader } from './source-stats-reader.js';

/** Collaborators required by the recursive tree copier. */
export interface RecursiveTreeCopierDependencies {
  readonly abortChecker: Ro<AbortSignalChecking>;
  readonly directoryCopier: Ro<DirectoryCopier>;
  readonly fileCopier: Ro<FileCopier>;
  readonly immediateLimiter: Ro<CopyLimiter>;
  readonly linkCopier: Ro<LinkCopier>;
  readonly policy: Ro<CopyPolicy>;
  readonly sourceStats: Ro<SourceStatsReader>;
}
