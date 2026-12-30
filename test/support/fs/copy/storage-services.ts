import type { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { ImmediateLimiter } from '@/core/fs/copy/policy/immediate-limiter.js';
import type { LimitedOptionalLstatReader } from '@/core/fs/copy/policy/limited-optional-lstat-reader.js';
import type { ModeTimeMetadataPreserver } from '@/core/fs/copy/entries/mode-time-metadata-preserver.js';
import type { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import type { RuntimeSourceStatsReader } from '@/core/fs/copy/entries/runtime-source-stats-reader.js';
import type { SafeCopyPolicy } from '@/core/fs/copy/policy/safe-copy-policy.js';

/**
 * Storage services shared by copy fixtures.
 */
export interface StorageServices {
  readonly calls: ErrorMappingFsCallRunner;
  readonly ensureParent: RuntimeParentDirectoryEnsurer;
  readonly errors: ErrnoErrorNormalizer;
  readonly limiter: ImmediateLimiter;
  readonly optionalLstat: LimitedOptionalLstatReader;
  readonly policy: SafeCopyPolicy;
  readonly preserver: ModeTimeMetadataPreserver;
  readonly sourceStats: RuntimeSourceStatsReader;
}
