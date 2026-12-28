import type { CurlInput } from './curl-input.js';
import type { CurlMethod } from './curl-method.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';

/** Final response handed to the curl response deliverer. */
export interface CurlDeliveryRequest {
  readonly errors: FsErrorMapper;
  readonly finalUrl: string;
  readonly input: CurlInput;
  readonly method: CurlMethod;
  readonly response: Response;
}
