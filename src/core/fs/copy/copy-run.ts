import type { CopyLimiter } from './copy-limiter.js';
import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Shared limiter and option context for one copy operation. */
export interface CopyRun {
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
}
