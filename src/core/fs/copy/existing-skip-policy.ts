import type { Ro } from '../../support/readonly/ro.js';
import type { SkipRequest } from './skip-request.js';

/** Decides whether update mode skips a destination newer than the source. */
export interface ExistingSkipPolicy {
  readonly shouldSkipExisting: (request: Ro<SkipRequest>) => Promise<boolean>;
}
