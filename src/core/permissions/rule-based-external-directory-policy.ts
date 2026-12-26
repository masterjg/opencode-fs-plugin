import type { ExternalDirectoryPolicy } from './external-directory-policy.js';
import type { ExternalDirectoryPolicyDependencies } from './external-directory-policy-dependencies.js';
import { ONE } from '../support/numbers/one.js';
import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';

/** Translates effective rules into existing canonical external directory roots. */
export class RuleBasedExternalDirectoryPolicy implements ExternalDirectoryPolicy {
  private readonly dependencies: Ro<ExternalDirectoryPolicyDependencies>;

  public constructor(dependencies: Ro<ExternalDirectoryPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  public async roots(
    rules: Ro<readonly PermissionRule[]>,
    concurrency: number,
  ): Promise<readonly string[]> {
    const relevant: readonly PermissionRule[] = rules.filter(
      (rule: Ro<PermissionRule>): boolean => this.dependencies.actionMatcher.matches(rule.action),
    );
    const allowed: string[] = [];
    for (const [index, rule] of relevant.entries()) {
      if (rule.effect !== 'allow') {
        continue;
      }
      const root: string | undefined = this.dependencies.rootPatternExtractor.extract(rule.resource);
      if (typeof root === 'undefined') {
        continue;
      }
      const later: readonly PermissionRule[] = relevant.slice(index + ONE);
      if (later.some((candidate: Ro<PermissionRule>): boolean => this.dependencies.invalidationChecker
        .invalidates(root, candidate))) {
        continue;
      }
      allowed.push(root);
    }
    const minimal: readonly string[] = this.dependencies.minimalRootSelector.select(allowed);
    return await this.dependencies.existingRootFilter.filter(minimal, concurrency);
  }
}
