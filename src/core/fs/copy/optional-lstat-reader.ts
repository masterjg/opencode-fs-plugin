import type { CopyLimiter } from './copy-limiter.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Reads optional destination metadata through a bounded copy limiter. */
export interface OptionalLstatReader {
  readonly read: (dest: string, limit: Ro<CopyLimiter>) => Promise<Stats | undefined>;
}
