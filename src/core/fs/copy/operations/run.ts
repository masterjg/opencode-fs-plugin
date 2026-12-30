import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { Options as CopyOptions } from '@/core/fs/copy/policy/options.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Shared limiter and option context for one copy operation.
 */
export interface Run {
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
}
