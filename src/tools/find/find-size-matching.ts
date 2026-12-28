import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Matches GNU `-size` expressions against entry sizes. */
export interface FindSizeMatching {
  readonly matches: (stats: Ro<Stats>, expression: string) => boolean;
}
