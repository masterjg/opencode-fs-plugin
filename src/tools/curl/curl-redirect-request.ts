import type { Ro } from '@/core/support/readonly/ro.js';

/** Inputs for applying cross-origin redirect header policy. */
export interface CurlRedirectRequest {
  readonly from: Ro<URL>;
  readonly hasBody: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: string;
  readonly to: Ro<URL>;
}
