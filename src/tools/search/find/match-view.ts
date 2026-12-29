import type { Options as FindOptions } from './options.js';
import type { Stats } from 'node:fs';

/** Render-time view of one matched find entry. */
export interface MatchView extends FindOptions {
  readonly depth: number;
  readonly display: string;
  readonly full: string;
  readonly root: string;
  readonly stats: Stats;
}
