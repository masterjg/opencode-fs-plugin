import type { StatFileStats } from './file-stats.js';
import type { StatInput } from './input.js';

/** One resolved stat target and the options used to format it. */
export interface StatView {
  readonly full: string;
  readonly input: StatInput;
  readonly link: string | undefined;
  readonly requested: string;
  readonly stats: StatFileStats;
}
