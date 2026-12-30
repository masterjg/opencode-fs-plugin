import type { Candidate as PermissionRuleCandidate } from '@/core/permissions/rule/candidate.js';

/**
 * Host permission lookup result carrying optional effective permission rules.
 */
export interface InfoSnapshot {
  readonly data?: Readonly<{
    readonly permissions?: readonly (PermissionRuleCandidate | null)[];
  }> | null | undefined;
  readonly permissions?: readonly (PermissionRuleCandidate | null)[] | undefined;
}
