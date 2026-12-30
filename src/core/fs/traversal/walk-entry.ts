import type { Stats } from 'node:fs';

/**
 * One filesystem entry yielded by a recursive tree walk.
 */
export interface WalkEntry {
  readonly name: string;
  readonly path: string;
  readonly stats: Stats;
}
