import * as path from 'node:path';
import { BasedExternalDirectoryPolicy } from '@/core/permissions/rule/based-external-directory-policy.js';
import { ExternalActionMatcher } from '@/core/permissions/wildcard/external-action-matcher.js';
import {
  directoryPolicyRootCases as externalDirectoryPolicyRootCases,
} from '@support/permissions/external/directory-policy-root-cases.js';
import { GlobPatternTranslator } from '@/core/permissions/wildcard/glob-pattern-translator.js';
import { OverlapRuleInvalidationChecker } from '@/core/permissions/overlap-rule-invalidation-checker.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RootOverlapResolver } from '@/core/permissions/rule/root-overlap-resolver.js';
import { RootPatternExtractor } from '@/core/permissions/wildcard/root-pattern-extractor.js';
import { RuntimeExistingDirectoryRootFilter } from '@/core/permissions/runtime-existing-directory-root-filter.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SortedMinimalRootSelector } from '@/core/permissions/sorted-minimal-root-selector.js';
import type { TestRuntime } from '@support/test-runtime.js';

type Effect = PermissionRule['effect'];
type RuleSpec = readonly [
effect: Effect,
resource: string,
action?: string,
];

const EXTERNAL = 'external_directory';

interface ExistingRootFixture {
  readonly dir: string;
  readonly file: string;
  readonly link: string;
  readonly missing: string;
}

interface ExistingRootCallback {
  readonly fixture: ExistingRootFixture;
  readonly policy: BasedExternalDirectoryPolicy;
}

/**
 * Creates the policy.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const makePolicy = (runtime: Ro<TestRuntime>): BasedExternalDirectoryPolicy => {
  const extractor = new RootPatternExtractor();
  const resolver = new RootOverlapResolver(extractor);
  return new BasedExternalDirectoryPolicy({
    actionMatcher: new ExternalActionMatcher(),
    existingRootFilter: new RuntimeExistingDirectoryRootFilter(runtime),
    globTranslator: new GlobPatternTranslator(),
    invalidationChecker: new OverlapRuleInvalidationChecker(resolver),
    minimalRootSelector: new SortedMinimalRootSelector(),
    rootPatternExtractor: extractor,
  });
};

/**
 * Handles the with policy operation.
 *
 * @param run The run input.
 */
const withPolicy = async (
  run: (
    policy: BasedExternalDirectoryPolicy,
    runtime: Ro<TestRuntime>,
    root: string,
  ) => Promise<void>,
): Promise<void> => {
  await sandboxSupport.withRootRuntime('fs-permission-policy-', async (runtime, root): Promise<void> => {
    await run(
      makePolicy(runtime),
      runtime,
      root,
    );
  });
};

/**
 * Handles the with seeded policy operation.
 *
 * @param run The run input.
 */
const withSeededPolicy = async (
  run: (policy: BasedExternalDirectoryPolicy, root: string) => Promise<void>,
): Promise<void> => {
  await withPolicy(async (policy, runtime, root): Promise<void> => {
    await Promise.all([
      'a',
      'b',
      'work',
    ].map(
      async (name: string): Promise<void> => await runtime.fs.mkdir(path.join(root, name)),
    ));
    await run(policy, root);
  });
};

/**
 * Handles the with existing roots operation.
 *
 * @param run The run input.
 */
const withExistingRoots = async (
  run: (callback: Ro<ExistingRootCallback>) => Promise<void>,
): Promise<void> => {
  await withPolicy(async (policy, runtime, root): Promise<void> => {
    const dir: string = path.join(root, 'dir');
    const file: string = path.join(root, 'file');
    const link: string = path.join(root, 'link');
    const missing: string = path.join(root, 'missing');
    await runtime.fs.mkdir(dir);
    await runtime.fs.writeFile(file, 'x');
    await runtime.fs.symlink(dir, link);
    await run({
      fixture: {
        dir,
        file,
        link,
        missing,
      },
      policy,
    });
  });
};

/**
 * Shared external-directory policy cases and fixtures.
 */
export const directoryPolicySupport = {
  /**
   * Handles the expand expected list operation.
   *
   * @param values The values input.
   * @param root The root input.
   * @returns The resulting value.
   */
  expandExpectedList: (values: readonly string[], root: string): string[] => values.map(
    (value: string): string => value.replaceAll('ROOT', root),
  ),

  /**
   * Handles the expand rules operation.
   *
   * @param specs The specs input.
   * @param root The root input.
   * @returns The resulting value.
   */
  expandRules: (specs: readonly RuleSpec[], root: string): PermissionRule[] => specs.map(
    ([
      effect,
      resource,
      action = EXTERNAL,
    ]: RuleSpec): PermissionRule => ({
      action,
      effect,
      resource: resource.replaceAll('ROOT', root),
    }),
  ),
  rootCases: externalDirectoryPolicyRootCases,

  /**
   * Handles the rule operation.
   *
   * @param effect The effect input.
   * @param resource The resource input.
   * @param action The action input.
   * @returns The resulting value.
   */
  rule: (effect: Effect, resource: string, action: string = EXTERNAL): PermissionRule => ({
    action,
    effect,
    resource,
  }),
  withExistingRoots,
  withSeededPolicy,
};
