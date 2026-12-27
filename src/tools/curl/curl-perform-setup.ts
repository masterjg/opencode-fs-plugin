import type { CurlErrorMapper } from './curl-error-mapper.js';
import type { CurlInput } from './curl-input.js';
import type { CurlRequest } from './curl-request.js';

/** Per-call request state handed to the curl performer. */
export interface CurlPerformSetup {
  readonly errors: CurlErrorMapper;
  readonly input: CurlInput;
  readonly prepared: CurlRequest;
  readonly signal: AbortSignal;
  readonly url: URL;
}
