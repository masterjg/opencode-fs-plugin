import type { CurlErrorMapper } from './curl-error-mapper.js';
import type { CurlHttpResult } from './curl-http-result.js';
import type { CurlInput } from './curl-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Rejects failing HTTP statuses after the redirect loop settles. */
export interface CurlStatusValidator {
  readonly validate: (
    result: Ro<CurlHttpResult>,
    input: Ro<CurlInput>,
    errors: Ro<CurlErrorMapper>,
  ) => Promise<void>;
}
