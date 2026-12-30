import { NO_VALUE } from '@/core/no-value.js';
import type { OverlapRuleInvalidationChecker } from '@/core/permissions/overlap-rule-invalidation-checker.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RuntimeExistingDirectoryRootFilter } from '@/core/permissions/runtime-existing-directory-root-filter.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { SortedMinimalRootSelector } from '@/core/permissions/sorted-minimal-root-selector.js';
import type {
  ExternalActionMatcher as WildcardExternalActionMatcher,
} from '@/core/permissions/wildcard/external-action-matcher.js';
import type {
  GlobPatternTranslator as WildcardGlobPatternTranslator,
} from '@/core/permissions/wildcard/glob-pattern-translator.js';
import type {
  RootPatternExtractor as WildcardRootPatternExtractor,
} from '@/core/permissions/wildcard/root-pattern-extractor.js';

/**
 * Translates effective rules into external roots and procage glob patterns.
 */
export class BasedExternalDirectoryPolicy {
  private readonly dependencies: Ro<ExternalDirectoryPolicyDependencies>;

  /**
   * Creates the based external directory policy instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ExternalDirectoryPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the accepted operation.
   *
   * @param relevant The relevant input.
   * @param targetFor The target for input.
   * @param invalidates The invalidates input.
   * @returns The resulting value.
   */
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
      const later: readonly PermissionRule[] = relevant.slice(index + SequenceIndexes.next);
      if (later.some((candidate: Ro<PermissionRule>): boolean => invalidates(target, candidate))) {
        continue;
      }
      accepted.push(target);
    }
    return [...new Set(accepted)];
  }

  /**
   * Extracts procage glob targets for allowed mid-path wildcard resources.
   *
   * @param rules The rules input.
   * @returns The resulting value.
   */
  public globs(rules: Ro<readonly PermissionRule[]>): readonly string[] {
    return BasedExternalDirectoryPolicy.accepted(
      this.relevant(rules),
      (resource: string): string | undefined => this.globFor(resource),
      (target: string, rule: Ro<PermissionRule>): boolean => this.dependencies.invalidationChecker
        .invalidatesGlob(target, rule),
    );
  }

  /**
   * Translates effective rules into existing canonical external directory roots.
   *
   * @param rules The rules input.
   * @param concurrency The concurrency input.
   * @returns The resulting value.
   */
  public async roots(
    rules: Ro<readonly PermissionRule[]>,
    concurrency: number,
  ): Promise<readonly string[]> {
    const accepted: readonly string[] = BasedExternalDirectoryPolicy.accepted(
      this.relevant(rules),
      (resource: string): string | undefined => this.dependencies.rootPatternExtractor.extract(resource),
      (target: string, rule: Ro<PermissionRule>): boolean => this.dependencies.invalidationChecker
        .invalidates(target, rule),
    );
    const minimal: readonly string[] = this.dependencies.minimalRootSelector.select(accepted);
    return await this.dependencies.existingRootFilter.filter(minimal, concurrency);
  }

  /**
   * Handles the glob for operation.
   *
   * @param resource The resource input.
   * @returns The resulting value.
   */
  private globFor(resource: string): string | undefined {
    if (typeof this.dependencies.rootPatternExtractor.extract(resource) !== 'undefined') {
      return NO_VALUE;
    }
    return this.dependencies.globTranslator.translate(resource);
  }

  /**
   * Handles the relevant operation.
   *
   * @param rules The rules input.
   * @returns The resulting value.
   */
  private relevant(rules: Ro<readonly PermissionRule[]>): readonly PermissionRule[] {
    return rules.filter(
      (rule: Ro<PermissionRule>): boolean => this.dependencies.actionMatcher.matches(rule.action),
    );
  }
}

/**
 * Collaborators required by the rule-based external-directory policy.
 */
interface ExternalDirectoryPolicyDependencies {
  readonly actionMatcher: Ro<WildcardExternalActionMatcher>;
  readonly existingRootFilter: Ro<RuntimeExistingDirectoryRootFilter>;
  readonly globTranslator: Ro<WildcardGlobPatternTranslator>;
  readonly invalidationChecker: Ro<OverlapRuleInvalidationChecker>;
  readonly minimalRootSelector: Ro<SortedMinimalRootSelector>;
  readonly rootPatternExtractor: Ro<WildcardRootPatternExtractor>;
}
