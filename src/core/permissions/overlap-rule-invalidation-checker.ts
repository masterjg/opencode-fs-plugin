import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootOverlapResolver as RuleRootOverlapResolver } from '@/core/permissions/rule/root-overlap-resolver.js';

/**
 * Invalidates allowed roots when a later non-allow rule overlaps them.
 */
export class OverlapRuleInvalidationChecker {
  private readonly overlapResolver: RuleRootOverlapResolver;

  /**
   * Creates the overlap rule invalidation checker instance.
   *
   * @param overlapResolver The overlap resolver input.
   */
  public constructor(overlapResolver: RuleRootOverlapResolver) {
    this.overlapResolver = overlapResolver;
  }

  /**
   * Handles the invalidates operation.
   *
   * @param root The root input.
   * @param rule The rule input.
   * @returns The resulting value.
   */
  public invalidates(root: string, rule: Ro<PermissionRule>): boolean {
    return rule.effect !== 'allow' && this.overlapResolver.overlaps(root, rule.resource);
  }

  /**
   * Handles the invalidates glob operation.
   *
   * @param pattern The pattern input.
   * @param rule The rule input.
   * @returns The resulting value.
   */
  public invalidatesGlob(pattern: string, rule: Ro<PermissionRule>): boolean {
    return rule.effect !== 'allow' && this.overlapResolver.globOverlaps(pattern, rule.resource);
  }
}
