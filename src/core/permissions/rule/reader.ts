import type { Context as PermissionContext } from '../context.js';
import type { Rules as PermissionRules } from './rules.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Reads effective agent and session permission rules for one caller identity. */
export interface Reader {
  read: (identity: Ro<PermissionContext>) => Promise<PermissionRules>;
}
