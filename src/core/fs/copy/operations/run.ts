import type { CopyLimiter } from '../policy/limiter.js';
import type { CopyOptions } from '../policy/options.js';
import type { Ro } from '../../../support/readonly/ro.js';

/** Shared limiter and option context for one copy operation. */
export interface CopyRun {
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
}
