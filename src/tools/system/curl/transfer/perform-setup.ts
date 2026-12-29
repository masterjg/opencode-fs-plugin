import type { CurlInput } from '../input.js';
import type { CurlRequest } from '../request.js';
import type { FsErrorMapper } from '../../../../core/execution/fs-error-mapper.js';

/** Per-call request state handed to the curl performer. */
export interface CurlPerformSetup {
  readonly errors: FsErrorMapper;
  readonly input: CurlInput;
  readonly prepared: CurlRequest;
  readonly signal: AbortSignal;
  readonly url: URL;
}
