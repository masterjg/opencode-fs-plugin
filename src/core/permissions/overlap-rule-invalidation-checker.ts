import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RootOverlapResolver } from './root-overlap-resolver.js';
import type { RuleInvalidationChecker } from './rule-invalidation-checker.js';

/** Invalidates allowed roots when a later non-allow rule overlaps them. */
export class OverlapRuleInvalidationChecker implements RuleInvalidationChecker {
  private readonly overlapResolver: RootOverlapResolver;

  public constructor(overlapResolver: RootOverlapResolver) {
    this.overlapResolver = overlapResolver;
  }

  public invalidates(root: string, rule: Ro<PermissionRule>): boolean {
    return rule.effect !== 'allow' && this.overlapResolver.overlaps(root, rule.resource);
  }
}
