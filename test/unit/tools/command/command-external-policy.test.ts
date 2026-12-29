import * as path from 'node:path';
import { expect, it } from 'vitest';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import type { PermissionRule } from '@/core/permissions/permission-rule.js';
import { PrepareCommand } from '@/tools/command/prepare-command.js';
import type { PreparedCagedCommand } from '@/tools/command/prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TestRuntime } from '@support/test-runtime.js';

const SYSTEM_PATH = commandFixtures.env([['PATH', '/usr/bin:/bin']]);
const RM_OPTIONS = {
  force: true,
  recursive: true,
};

/** Builds external-directory permission rules with a root placeholder. */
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

/** Prepares one command with permission rules and schedules temp cleanup. */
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
    expect(prepared.pathDecider).toBeUndefined();
  }, { env: SYSTEM_PATH });
});

it('enables a path decider when an external ask rule exists', async (): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const prepared = await prepareWithRules(
      fixture.ctx,
      fixture.runtime,
      externalRules(
        'ask',
        ['ROOT/ask/**'],
        fixture.root,
      ),
    );
    expect(typeof prepared.pathDecider).toBe('function');
  }, { env: SYSTEM_PATH });
});
