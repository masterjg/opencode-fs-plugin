import type { Options as GrepOptions } from '@/tools/search/grep/options.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Captured buffer identity, options, and rows for one grep scan.
 */
export interface LineRequest {
  readonly name: string;
  readonly options: Ro<GrepOptions>;
  readonly rows: readonly string[];
}
