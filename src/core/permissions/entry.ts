import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One filesystem or trusted resource that must be authorized.
 */
export interface Entry {
  readonly boundary: string;
  readonly resource?: string;
  readonly target: ResolvedTarget;
}
