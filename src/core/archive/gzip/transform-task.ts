import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One resolved gzip-style transform source and destination. */
export interface TransformTask {
  readonly destination: ResolvedTarget;
  readonly requested: string;
  readonly source: ResolvedTarget;
}
