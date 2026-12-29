import type { Stats } from 'node:fs';

/** One matched filesystem entry with its scan context. */
export interface FindEntry {
  readonly depth: number;
  readonly full: string;
  readonly isRoot: boolean;
  readonly requested: string;
  readonly root: string;
  readonly stats: Stats;
}
