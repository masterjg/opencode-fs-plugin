import type { CurlHttpResult } from './curl-http-result.js';
import type { CurlInput } from './curl-input.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Rejects failing HTTP statuses after the redirect loop settles. */
export interface CurlStatusValidator {
  readonly validate: (
    result: Ro<CurlHttpResult>,
    input: Ro<CurlInput>,
    errors: Ro<FsErrorMapper>,
  ) => Promise<void>;
}
