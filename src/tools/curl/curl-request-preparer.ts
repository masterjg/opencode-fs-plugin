import type { CurlInput } from './curl-input.js';
import type { CurlRequest } from './curl-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validates curl input and prepares method, headers, and body. */
export interface CurlRequestPreparer {
  readonly prepare: (input: Ro<CurlInput>) => CurlRequest;
}
