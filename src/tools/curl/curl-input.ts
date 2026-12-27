import type { CurlMethod } from './curl-method.js';

/** Input for the `curl` tool. */
export interface CurlInput {
  readonly body?: string;
  readonly checksum?: string;
  readonly failOnError?: boolean;
  readonly followRedirects?: boolean;
  readonly headers?: Readonly<Record<string, string>>;
  readonly json?: unknown;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  readonly method?: CurlMethod;
  readonly output?: string;
  readonly timeoutMs?: number;
  readonly url: string;
}
