import type { PermissionRule } from '../../src/core/permissions.js';

export const ALLOW = 'allow';
export const DENY = 'deny';
export const ASK = 'ask';

/** Builds one permission rule for the translation cases. */
export const permissionRule = function permissionRule(
  effect: PermissionRule['effect'],
  resource: string,
  action: string = 'external_directory',
): PermissionRule {
  return {
    action,
    effect,
    resource,
  };
};

export interface RootCase {
  readonly expected: readonly string[];
  readonly name: string;
  readonly rules: readonly PermissionRule[];
}
