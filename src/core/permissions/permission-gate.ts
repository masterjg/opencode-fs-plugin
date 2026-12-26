import type { PermissionEntry } from './permission-entry.js';
import type { PermissionRules } from './permission-rules.js';
import type { Ro } from '../support/readonly/ro.js';

/** Authorizes tool resources against effective OpenCode permissions. */
export interface PermissionGate {
  assert: (entries: Ro<readonly PermissionEntry[]>) => Promise<void>;
  assertExternal: (entries: Ro<readonly PermissionEntry[]>) => Promise<void>;
  assertTrusted: (resources: readonly string[]) => Promise<void>;
  rules: () => Promise<PermissionRules>;
}
