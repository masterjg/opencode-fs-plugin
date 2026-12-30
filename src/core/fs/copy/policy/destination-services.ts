import type { LimitedOptionalLstatReader } from '@/core/fs/copy/policy/limited-optional-lstat-reader.js';
import type { ModeTimeMetadataPreserver } from '@/core/fs/copy/entries/mode-time-metadata-preserver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { SafeCopyPolicy } from '@/core/fs/copy/policy/safe-copy-policy.js';

/**
 * Shared collaborators for copy destination guards and metadata preservation.
 */
export interface DestinationServices {
  readonly optionalLstat: Ro<LimitedOptionalLstatReader>;
  readonly policy: Ro<SafeCopyPolicy>;
  readonly preserver: Ro<ModeTimeMetadataPreserver>;
  readonly runtime: Ro<Runtime>;
}
