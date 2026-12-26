import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';

/** Detects later non-allow rules that invalidate an allowed root. */
export interface RuleInvalidationChecker {
  readonly invalidates: (root: string, rule: Ro<PermissionRule>) => boolean;
}
