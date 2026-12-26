import type { Ro } from '../../support/readonly/ro.js';

/** Fully defaulted options used by a recursive filesystem walk. */
export interface ResolvedWalkOptions {
  readonly concurrency: number;
  readonly followSymlinks: boolean;
  readonly includeHidden: boolean;
  readonly maxDepth?: number;
  readonly recursive: boolean;
  readonly signal: Ro<AbortSignal>;
}
