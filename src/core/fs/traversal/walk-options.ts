import type { Ro } from '../../support/readonly/ro.js';

/** Options controlling a recursive filesystem walk. */
export interface WalkOptions {
  readonly concurrency?: number;
  readonly followSymlinks?: boolean;
  readonly includeHidden?: boolean;
  readonly maxDepth?: number;
  readonly recursive?: boolean;
  readonly signal?: Ro<AbortSignal>;
}
