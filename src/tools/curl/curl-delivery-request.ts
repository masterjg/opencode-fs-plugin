import type { CurlErrorMapper } from './curl-error-mapper.js';
import type { CurlInput } from './curl-input.js';
import type { CurlMethod } from './curl-method.js';

/** Final response handed to the curl response deliverer. */
export interface CurlDeliveryRequest {
  readonly errors: CurlErrorMapper;
  readonly finalUrl: string;
  readonly input: CurlInput;
  readonly method: CurlMethod;
  readonly response: Response;
}
