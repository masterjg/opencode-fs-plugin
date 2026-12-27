import type { CurlHttpJob } from './curl-http-job.js';
import type { CurlHttpResult } from './curl-http-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Executes an HTTP request with redirects and per-hop authorization. */
export interface CurlHttpRequester {
  readonly follow: (ctx: Ro<RunContext>, job: Ro<CurlHttpJob>) => Promise<CurlHttpResult>;
}
