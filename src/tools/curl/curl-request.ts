import type { CurlMethod } from './curl-method.js';

/** Prepared HTTP request passed to the fetch loop. */
export interface CurlRequest {
  readonly body: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: CurlMethod;
}
