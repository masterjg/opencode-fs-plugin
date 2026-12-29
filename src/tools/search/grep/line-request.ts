import type { Options as GrepOptions } from './options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Captured buffer identity, options, and rows for one grep scan. */
export interface LineRequest {
  readonly name: string;
  readonly options: Ro<GrepOptions>;
  readonly rows: readonly string[];
}
