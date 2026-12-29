import { expect, it } from 'vitest';
import { externalDirectoryPolicySupport } from '@support/permissions/external-directory-policy-support.js';
import type { PermissionRule } from '@/core/permissions/permission-rule.js';
import type { RuleBasedExternalDirectoryPolicy } from '@/core/permissions/rule-based-external-directory-policy.js';

type RuleFactory = (
  effect: PermissionRule['effect'],
  resource: string,
  action?: string,
) => PermissionRule;

/** Runs with seeded directories and the external-directory policy. */
const withGlobPolicy = async function withGlobPolicy(
  run: (
    policy: RuleBasedExternalDirectoryPolicy,
    rule: RuleFactory,
    root: string,
  ) => void,
): Promise<void> {
  await externalDirectoryPolicySupport.withSeededPolicy(async (policy, root): Promise<void> => {
    await Promise.resolve();
    run(
      policy,
      externalDirectoryPolicySupport.rule,
      root,
    );
  });
};

it('extracts translated procage glob rules for allowed mid-path patterns', async (): Promise<void> => {
  await withGlobPolicy((policy, rule, root): void => {
    const rules = [
      rule('allow', `${root}/*/cache/**`),
      rule('allow', `${root}/work/**`),
      rule('allow', `${root}/work/*`),
      rule('allow', '*'),
      rule('allow', `${root}/work`),
      rule(
        'allow',
        `${root}/?/cache/**`,
        'external_*',
      ),
      rule(
        'allow',
        `${root}/other/**`,
        'fs_command',
      ),
    ];
    expect(policy.globs(rules)).toEqual([
      `${root}/**/cache/**`,
      `${root}/?/cache/**`,
    ]);
  });
});

it('deduplicates globs and drops later overlapping non-allow rules', async (): Promise<void> => {
  await withGlobPolicy((policy, rule, root): void => {
    const rules = [
      rule('deny', '/var/**'),
      rule('allow', `${root}/one/*/settings/**`),
      rule('allow', `${root}/one/*/settings/**`),
      rule('deny', `${root}/two/**`),
      rule('allow', `${root}/three/*/x/**`),
      rule('ask', `${root}/three/secret/*/x/**`),
    ];
    expect(policy.globs(rules)).toEqual([`${root}/one/**/settings/**`]);
  });
});

it('detects external-directory ask rules for path decider enablement', async (): Promise<void> => {
  await withGlobPolicy((policy, rule, root): void => {
    expect(policy.hasAsk([
      rule('ask', `${root}/ask/**`),
    ])).toBe(true);
    expect(policy.hasAsk([
      rule(
        'ask',
        `${root}/ask/**`,
        'external_*',
      ),
    ])).toBe(true);
    expect(policy.hasAsk([
      rule(
        'ask',
        `${root}/ask/**`,
        'fs_command',
      ),
      rule('allow', `${root}/allow/**`),
    ])).toBe(false);
    expect(policy.hasAsk([])).toBe(false);
  });
});
