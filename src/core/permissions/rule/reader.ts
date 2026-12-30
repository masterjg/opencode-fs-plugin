import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Reads effective agent and session permission rules for one caller identity.
 */
export interface Reader {
  read: (identity: Ro<PermissionContext>) => Promise<PermissionRules>;
}
