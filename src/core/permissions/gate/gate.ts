import type { Entry as PermissionEntry } from '../entry.js';
import type { Rules as PermissionRules } from '../rule/rules.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Authorizes tool resources against effective OpenCode permissions. */
export interface Gate {
  assert: (entries: Ro<readonly PermissionEntry[]>) => Promise<void>;
  assertExternal: (entries: Ro<readonly PermissionEntry[]>) => Promise<void>;
  assertTrusted: (resources: readonly string[]) => Promise<void>;
  rules: () => Promise<PermissionRules>;
}
