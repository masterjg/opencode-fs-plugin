import * as path from 'node:path';
import { BasedExternalDirectoryPolicy } from '@/core/permissions/rule/based-external-directory-policy.js';
import { ExternalActionMatcher } from '@/core/permissions/wildcard/external-action-matcher.js';
import { externalDirectoryPolicyCaseTable } from '@support/permissions/external-directory-policy-case-table.js';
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
type RootCase = readonly [
name: string,
rules: readonly RuleSpec[],
expected: readonly string[],
];

const ALLOW = 'allow';

const ASK = 'ask';

const DENY = 'deny';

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

const effectOf = (value: string): Effect => {
  if (value === ALLOW) {
    return ALLOW;
  }
  if (value === ASK) {
    return ASK;
  }
  if (value === DENY) {
    return DENY;
  }
  throw new Error(`Unknown effect: ${value}`);
};

const parseRule = (row: string): RuleSpec => {
  const [
    effect = '',
    resource = '',
    action = EXTERNAL,
  ] = row.split(':');
  return [
    effectOf(effect),
    resource,
    action,
  ];
};

const parseRules = (value: string): readonly RuleSpec[] => {
  if (value === '') {
    return [];
  }
  return value.split(';').map((row: string): RuleSpec => parseRule(row));
};

const parseExpected = (value: string): readonly string[] => {
  if (value === '') {
    return [];
  }
  return value.split(';');
};

const parseCase = (row: string): RootCase => {
  const [
    name = '',
    rules = '',
    expected = '',
  ] = row.split('|');
  return [
    name,
    parseRules(rules),
    parseExpected(expected),
  ];
};

const ROOT_CASES: readonly RootCase[] = externalDirectoryPolicyCaseTable.rows.map(
  (row: string): RootCase => parseCase(row),
);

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

/** Shared external-directory policy cases and fixtures. */
export const externalDirectoryPolicySupport = {
  expandExpectedList: (values: readonly string[], root: string): string[] => values.map(
    (value: string): string => value.replaceAll('ROOT', root),
  ),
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
  rootCases: ROOT_CASES,
  rule: (effect: Effect, resource: string, action: string = EXTERNAL): PermissionRule => ({
    action,
    effect,
    resource,
  }),
  withExistingRoots,
  withSeededPolicy,
};
