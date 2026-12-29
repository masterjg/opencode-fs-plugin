import type { ResolvedTarget } from '../sandbox/targets/resolved-target.js';

/** One filesystem or trusted resource that must be authorized. */
export interface PermissionEntry {
  readonly boundary: string;
  readonly resource?: string;
  readonly target: ResolvedTarget;
}
