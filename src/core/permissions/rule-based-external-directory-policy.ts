import { NO_VALUE } from '../support/absent/no-value.js';
import { ONE } from '../support/numbers/one.js';
import type { OverlapRuleInvalidationChecker } from './overlap-rule-invalidation-checker.js';
import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RuntimeExistingDirectoryRootFilter } from './runtime-existing-directory-root-filter.js';
import type { SortedMinimalRootSelector } from './sorted-minimal-root-selector.js';
import type { WildcardExternalActionMatcher } from './wildcard-external-action-matcher.js';
import type { WildcardGlobPatternTranslator } from './wildcard-glob-pattern-translator.js';
import type { WildcardRootPatternExtractor } from './wildcard-root-pattern-extractor.js';

/** Translates effective rules into external roots and procage glob patterns. */
export class RuleBasedExternalDirectoryPolicy {
  private readonly dependencies: Ro<ExternalDirectoryPolicyDependencies>;

  public constructor(dependencies: Ro<ExternalDirectoryPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  private static accepted(
    relevant: readonly PermissionRule[],
    targetFor: (resource: string) => string | undefined,
    invalidates: (target: string, rule: Ro<PermissionRule>) => boolean,
  ): readonly string[] {
    const accepted: string[] = [];
    for (const [index, rule] of relevant.entries()) {
      if (rule.effect !== 'allow') {
        continue;
      }
      const target: string | undefined = targetFor(rule.resource);
      if (typeof target === 'undefined') {
        continue;
      }
      const later: readonly PermissionRule[] = relevant.slice(index + ONE);
      if (later.some((candidate: Ro<PermissionRule>): boolean => invalidates(target, candidate))) {
        continue;
      }
      accepted.push(target);
    }
    return [...new Set(accepted)];
  }

  /** Extracts procage glob targets for allowed mid-path wildcard resources. */
  public globs(rules: Ro<readonly PermissionRule[]>): readonly string[] {
    return RuleBasedExternalDirectoryPolicy.accepted(
      this.relevant(rules),
      (resource: string): string | undefined => this.globFor(resource),
      (target: string, rule: Ro<PermissionRule>): boolean => this.dependencies.invalidationChecker
        .invalidatesGlob(target, rule),
    );
  }

  /** Reports whether any effective external-directory rule requests approval. */
  public hasAsk(rules: Ro<readonly PermissionRule[]>): boolean {
    return this.relevant(rules).some((rule: Ro<PermissionRule>): boolean => rule.effect === 'ask');
  }

  /** Translates effective rules into existing canonical external directory roots. */
  public async roots(
    rules: Ro<readonly PermissionRule[]>,
    concurrency: number,
  ): Promise<readonly string[]> {
    const accepted: readonly string[] = RuleBasedExternalDirectoryPolicy.accepted(
      this.relevant(rules),
      (resource: string): string | undefined => this.dependencies.rootPatternExtractor.extract(resource),
      (target: string, rule: Ro<PermissionRule>): boolean => this.dependencies.invalidationChecker
        .invalidates(target, rule),
    );
    const minimal: readonly string[] = this.dependencies.minimalRootSelector.select(accepted);
    return await this.dependencies.existingRootFilter.filter(minimal, concurrency);
  }

  private globFor(resource: string): string | undefined {
    if (typeof this.dependencies.rootPatternExtractor.extract(resource) !== 'undefined') {
      return NO_VALUE;
    }
    return this.dependencies.globTranslator.translate(resource);
  }

  private relevant(rules: Ro<readonly PermissionRule[]>): readonly PermissionRule[] {
    return rules.filter(
      (rule: Ro<PermissionRule>): boolean => this.dependencies.actionMatcher.matches(rule.action),
    );
  }
}

/** Collaborators required by the rule-based external-directory policy. */
interface ExternalDirectoryPolicyDependencies {
  readonly actionMatcher: Ro<WildcardExternalActionMatcher>;
  readonly existingRootFilter: Ro<RuntimeExistingDirectoryRootFilter>;
  readonly globTranslator: Ro<WildcardGlobPatternTranslator>;
  readonly invalidationChecker: Ro<OverlapRuleInvalidationChecker>;
  readonly minimalRootSelector: Ro<SortedMinimalRootSelector>;
  readonly rootPatternExtractor: Ro<WildcardRootPatternExtractor>;
}
