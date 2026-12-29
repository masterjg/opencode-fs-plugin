import type { Limiter as CopyLimiter } from '../policy/limiter.js';
import type { Options as CopyOptions } from '../policy/options.js';
import type { Ro } from '../../../support/readonly/ro.js';

/** Shared limiter and option context for one copy operation. */
export interface Run {
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
}
