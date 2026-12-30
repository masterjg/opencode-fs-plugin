import type { FileStats as StatFileStats } from '@/tools/filesystem/inspect/stat/file-stats.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';

/**
 * One resolved stat target and the options used to format it.
 */
export interface View {
  readonly full: string;
  readonly input: StatInput;
  readonly link: string | undefined;
  readonly requested: string;
  readonly stats: StatFileStats;
}
