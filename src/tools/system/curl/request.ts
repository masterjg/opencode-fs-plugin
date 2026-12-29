import type { Method as CurlMethod } from './method.js';

/** Prepared HTTP request passed to the fetch loop. */
export interface Request {
  readonly body: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: CurlMethod;
}
