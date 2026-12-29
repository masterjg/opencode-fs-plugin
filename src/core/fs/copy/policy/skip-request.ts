import type { Limiter as CopyLimiter } from './limiter.js';
import type { Options as CopyOptions } from './options.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Existing-target comparison request for update copy mode. */
export interface SkipRequest {
  readonly dest: string;
  readonly limit: Ro<CopyLimiter>;
  readonly options: Ro<CopyOptions>;
  readonly stats: Ro<Stats>;
}
