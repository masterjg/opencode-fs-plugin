import type { ExistingDirectoryRootFilter } from './existing-directory-root-filter.js';
import type { ExternalActionMatcher } from './external-action-matcher.js';
import type { MinimalRootSelector } from './minimal-root-selector.js';
import type { RootPatternExtractor } from './root-pattern-extractor.js';
import type { RuleInvalidationChecker } from './rule-invalidation-checker.js';

/** Collaborators required by the rule-based external-directory policy. */
export interface ExternalDirectoryPolicyDependencies {
  readonly actionMatcher: ExternalActionMatcher;
  readonly existingRootFilter: ExistingDirectoryRootFilter;
  readonly invalidationChecker: RuleInvalidationChecker;
  readonly minimalRootSelector: MinimalRootSelector;
  readonly rootPatternExtractor: RootPatternExtractor;
}
