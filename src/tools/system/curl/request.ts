import type { Method as CurlMethod } from '@/tools/system/curl/method.js';

/**
 * Prepared HTTP request passed to the fetch loop.
 */
export interface Request {
  readonly body: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: CurlMethod;
}
