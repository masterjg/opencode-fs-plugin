import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import type { Request as CurlRequest } from '@/tools/system/curl/request.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';

/**
 * Per-call request state handed to the curl performer.
 */
export interface PerformSetup {
  readonly errors: FsErrorMapper;
  readonly input: CurlInput;
  readonly prepared: CurlRequest;
  readonly signal: AbortSignal;
  readonly url: URL;
}
