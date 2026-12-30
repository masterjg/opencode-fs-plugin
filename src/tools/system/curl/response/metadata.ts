import type { Method as CurlMethod } from '@/tools/system/curl/method.js';

/**
 * Response metadata reported after a curl request completes.
 */
export interface Metadata {
  readonly headers: Readonly<Record<string, string>>;
  readonly method: CurlMethod;
  readonly output: string | null;
  readonly status: number;
  readonly statusText: string;
  readonly url: string;
}
