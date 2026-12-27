import type { CopyLimiter } from './copy-limiter.js';
import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Reads source metadata through a bounded copy limiter. */
export interface SourceStatsReader {
  readonly read: (
    src: string,
    options: Ro<CopyOptions>,
    limit: Ro<CopyLimiter>,
  ) => Promise<Stats>;
}
