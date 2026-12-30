import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import type { Method as CurlMethod } from '@/tools/system/curl/method.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';

/**
 * Final response handed to the curl response deliverer.
 */
export interface DeliveryRequest {
  readonly errors: FsErrorMapper;
  readonly finalUrl: string;
  readonly input: CurlInput;
  readonly method: CurlMethod;
  readonly response: Response;
}
