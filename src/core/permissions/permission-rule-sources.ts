import type { Ro } from '../support/readonly/ro.js';

/** Host sources used to read agent and session permission rules. */
export interface PermissionRuleSources {
  readonly agent?: { readonly get: unknown } | null;
  readonly location?: Ro<{ readonly directory: string }>;
  readonly session?: { readonly get: unknown } | null;
}
