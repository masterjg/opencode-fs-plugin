import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RuleRootOverlapResolver } from './rule-root-overlap-resolver.js';

/** Invalidates allowed roots when a later non-allow rule overlaps them. */
export class OverlapRuleInvalidationChecker {
  private readonly overlapResolver: RuleRootOverlapResolver;

  public constructor(overlapResolver: RuleRootOverlapResolver) {
    this.overlapResolver = overlapResolver;
  }

  public invalidates(root: string, rule: Ro<PermissionRule>): boolean {
    return rule.effect !== 'allow' && this.overlapResolver.overlaps(root, rule.resource);
  }

  public invalidatesGlob(pattern: string, rule: Ro<PermissionRule>): boolean {
    return rule.effect !== 'allow' && this.overlapResolver.globOverlaps(pattern, rule.resource);
  }
}
