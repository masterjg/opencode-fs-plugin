import type { CopyLimiter } from './copy-limiter.js';
import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Existing-target comparison request for update copy mode. */
export interface SkipRequest {
  readonly dest: string;
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
  readonly stats: Ro<Stats>;
}
