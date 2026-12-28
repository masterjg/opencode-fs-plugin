import type { LinkCreationRequest } from './link-creation-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Creates links for one or more sources. */
export interface LinkCreator {
  readonly createAll: (request: Ro<LinkCreationRequest>) => Promise<string[]>;
}
