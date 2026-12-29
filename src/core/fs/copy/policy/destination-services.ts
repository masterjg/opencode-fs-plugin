import type { LimitedOptionalLstatReader } from './limited-optional-lstat-reader.js';
import type { ModeTimeMetadataPreserver } from '../entries/mode-time-metadata-preserver.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Runtime } from '../../../runtime/runtime.js';
import type { SafeCopyPolicy } from './safe-copy-policy.js';

/** Shared collaborators for copy destination guards and metadata preservation. */
export interface CopyDestinationServices {
  readonly optionalLstat: Ro<LimitedOptionalLstatReader>;
  readonly policy: Ro<SafeCopyPolicy>;
  readonly preserver: Ro<ModeTimeMetadataPreserver>;
  readonly runtime: Ro<Runtime>;
}
