import type { CurlErrorMapper } from './curl-error-mapper.js';

/** Parameters for one scripted HTTP fetch loop. */
export interface CurlHttpJob {
  readonly body: string | undefined;
  readonly errors: CurlErrorMapper;
  readonly followRedirects: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly maxRedirects: number;
  readonly method: string;
  readonly signal: AbortSignal;
  readonly url: URL;
}
