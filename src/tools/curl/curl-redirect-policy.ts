import type { CurlRedirectRequest } from './curl-redirect-request.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** URL parsing and redirect policy helpers for curl requests. */
export interface CurlRedirectPolicy {
  headersForRedirect: (request: Ro<CurlRedirectRequest>) => Record<string, string>;
  readonly nextRedirectUrl: (
    location: string,
    current: Ro<URL>,
    errors: Ro<FsErrorMapper>,
  ) => URL;
  readonly parseUrl: (value: string) => URL;
  readonly redirectLocation: (response: Ro<Response>) => string | null;
  readonly rewriteAfterPolicy: (
    status: number,
    method: string,
    body: string | undefined,
  ) => { readonly body: string | undefined; readonly method: string };
}
