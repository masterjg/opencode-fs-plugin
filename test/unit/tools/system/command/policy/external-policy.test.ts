import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import { PrepareCommand } from '@/tools/system/command/execution/prepare-command.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TestRuntime } from '@support/test-runtime.js';

const SYSTEM_PATH = commandFixtures.env([['PATH', '/usr/bin:/bin']]);

const RM_OPTIONS = {
  force: true,
  recursive: true,
};

/**
 * Builds external-directory permission rules with a root placeholder.
 *
 * @param effect The effect input.
 * @param resources The resources input.
 * @param root The root input.
 * @returns The resulting value.
 */
const externalRules = function externalRules(
  effect: PermissionRule['effect'],
  resources: readonly string[],
  root: string,
): PermissionRule[] {
  return resources.map((resource: string): PermissionRule => ({
    action: 'external_directory',
    effect,
    resource: resource.replaceAll('ROOT', root),
  }));
};

/**
 * Prepares one command with permission rules and schedules temp cleanup.
 *
 * @param ctx The ctx input.
 * @param runtime The runtime input.
 * @param rules The rules input.
 * @returns The resulting value.
 */
const prepareWithRules = async function prepareWithRules(
  ctx: Ro<RunContext>,
  runtime: Ro<TestRuntime>,
  rules: readonly PermissionRule[],
): Promise<PreparedCagedCommand> {
  const permission = contextFixture.gate(rules);
  const prepared: PreparedCagedCommand = await new PrepareCommand().prepare({
    ...ctx,
    permission,
  }, { command: 'true' });
  runtime.addCleanup(async (): Promise<void> => {
    await runtime.fs.rm(prepared.tempDir, RM_OPTIONS);
  });
  return prepared;
};

it('derives external roots and glob rules from permissions', async (): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const work: string = path.join(fixture.root, 'work');
    await fixture.runtime.fs.mkdir(work);
    const prepared = await prepareWithRules(
      fixture.ctx,
      fixture.runtime,
      externalRules(
        'allow',
        ['ROOT/work/**', 'ROOT/*/cache/**'],
        fixture.root,
      ),
    );
    expect(prepared.externalRoots).toEqual([await fixture.runtime.fs.realpath(work)]);
    expect(prepared.externalGlobs).toEqual([`${fixture.root}/**/cache/**`]);
    expect(typeof prepared.pathDecider).toBe('function');
  }, { env: SYSTEM_PATH });
});

it('installs a path decider without ask rules', async (): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const prepared = await prepareWithRules(
      fixture.ctx,
      fixture.runtime,
      [],
    );
    expect(typeof prepared.pathDecider).toBe('function');
  }, { env: SYSTEM_PATH });
});
