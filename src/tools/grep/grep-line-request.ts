import type { GrepOptions } from './grep-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Captured buffer identity, options, and rows for one grep scan. */
export interface GrepLineRequest {
  readonly name: string;
  readonly options: Ro<GrepOptions>;
  readonly rows: readonly string[];
}
