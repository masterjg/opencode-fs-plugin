import type { FileStats as StatFileStats } from './file-stats.js';
import type { Input as StatInput } from './input.js';

/** One resolved stat target and the options used to format it. */
export interface View {
  readonly full: string;
  readonly input: StatInput;
  readonly link: string | undefined;
  readonly requested: string;
  readonly stats: StatFileStats;
}
