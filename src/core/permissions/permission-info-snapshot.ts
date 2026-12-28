import type { PermissionRuleCandidate } from './permission-rule-candidate.js';

/** Host permission lookup result carrying optional effective permission rules. */
export interface PermissionInfoSnapshot {
  readonly data?: Readonly<{
    readonly permissions?: readonly (PermissionRuleCandidate | null)[];
  }> | null | undefined;
  readonly permissions?: readonly (PermissionRuleCandidate | null)[] | undefined;
}
