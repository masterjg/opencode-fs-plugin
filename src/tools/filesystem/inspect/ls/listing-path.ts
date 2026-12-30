import type { Stats } from 'node:fs';

/**
 * One resolved directory or entry path traversed by the ls lister.
 */
export interface ListingPath {
  readonly depth: number;
  readonly full: string;
  readonly requested: string;
  readonly stats: Stats;
}
