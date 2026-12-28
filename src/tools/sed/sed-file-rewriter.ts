import type { Ro } from '@/core/support/readonly/ro.js';
import type { SedRewriteRequest } from './sed-rewrite-request.js';

/** Rewrites resolved files in place with parsed sed substitutions. */
export interface SedFileRewriter {
  readonly rewrite: (request: Ro<SedRewriteRequest>) => Promise<void>;
}
