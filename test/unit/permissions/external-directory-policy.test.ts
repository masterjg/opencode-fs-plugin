import { expect, it } from 'vitest';
import {
  directoryPolicySupport as externalDirectoryPolicySupport,
} from '@support/permissions/external/directory-policy-support.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';

const ROOT_SCAN_CONCURRENCY = 2;

it('derives existing external roots from permission rules', async (): Promise<void> => {
  await externalDirectoryPolicySupport.withSeededPolicy(async (policy, root): Promise<void> => {
    await Promise.all(externalDirectoryPolicySupport.rootCases.map(
      async ([
        name,
        specs,
        expected,
      ]): Promise<void> => {
        const rules: PermissionRule[] = externalDirectoryPolicySupport.expandRules(specs, root);
        const expanded: string[] = externalDirectoryPolicySupport.expandExpectedList(expected, root);
        expect(await policy.roots(rules, ROOT_SCAN_CONCURRENCY), name).toEqual(expanded);
      },
    ));
  });
});

it('filters permission roots to existing canonical directories', async (): Promise<void> => {
  await externalDirectoryPolicySupport.withExistingRoots(async ({ fixture, policy }): Promise<void> => {
    const rules: PermissionRule[] = [
      externalDirectoryPolicySupport.rule('allow', `${fixture.dir}/**`),
      externalDirectoryPolicySupport.rule('allow', `${fixture.file}/**`),
      externalDirectoryPolicySupport.rule('allow', `${fixture.link}/**`),
      externalDirectoryPolicySupport.rule('allow', `${fixture.missing}/**`),
    ];
    expect(await policy.roots(rules, ROOT_SCAN_CONCURRENCY)).toEqual([fixture.dir]);
    expect(await policy.roots([], ROOT_SCAN_CONCURRENCY)).toEqual([]);
  });
});
