import type { FindOptions } from './find-options.js';
import type { Stats } from 'node:fs';

/** Render-time view of one matched find entry. */
export interface FindMatchView extends FindOptions {
  readonly depth: number;
  readonly display: string;
  readonly full: string;
  readonly root: string;
  readonly stats: Stats;
}
