import type { CopyPolicy } from './copy-policy.js';
import type { MetadataPreserver } from './metadata-preserver.js';
import type { OptionalLstatReader } from './optional-lstat-reader.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Shared collaborators for copy destination operations. */
export interface CopyDestinationDependencies {
  readonly optionalLstat: Ro<OptionalLstatReader>;
  readonly policy: Ro<CopyPolicy>;
  readonly preserver: Ro<MetadataPreserver>;
  readonly runtime: Ro<Runtime>;
}
