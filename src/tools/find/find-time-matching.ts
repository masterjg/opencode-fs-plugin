import type { FindInput } from './find-input.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Evaluates find time windows, references, and time fields. */
export interface FindTimeMatching {
  readonly matchesAge: (stats: Ro<Stats>, input: Ro<FindInput>) => boolean;
  readonly newerMatches: (stats: Ro<Stats>, patterns: Ro<FindPatterns>) => boolean;
  readonly timeValue: (stats: Ro<Stats>, field: string) => number;
}
