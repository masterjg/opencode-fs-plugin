import type { PermissionContext } from './permission-context.js';
import type { PermissionRules } from './permission-rules.js';
import type { Ro } from '../support/readonly/ro.js';

/** Reads effective agent and session permission rules for one caller identity. */
export interface PermissionRulesReader {
  read: (identity: Ro<PermissionContext>) => Promise<PermissionRules>;
}
