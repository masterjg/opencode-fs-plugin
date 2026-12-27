import type { CopyLimiter } from './copy-limiter.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Preserves source metadata onto a copied destination. */
export interface MetadataPreserver {
  readonly preserve: (
    dest: string,
    stats: Ro<Stats>,
    limit?: Ro<CopyLimiter>,
  ) => Promise<void>;
}
