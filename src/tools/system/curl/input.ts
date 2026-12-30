import type { Method as CurlMethod } from '@/tools/system/curl/method.js';

/**
 * Input for the `curl` tool.
 */
export interface Input {
  readonly body?: string;
  readonly checksum?: string;
  readonly failOnError?: boolean;
  readonly followRedirects?: boolean;
  readonly headers?: Readonly<Record<string, string>>;

  /**
   * JSON request body; the value is serialized with JSON.stringify.
   */
  readonly json?: unknown;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  readonly method?: CurlMethod;
  readonly output?: string;
  readonly timeoutMs?: number;
  readonly url: string;
}
