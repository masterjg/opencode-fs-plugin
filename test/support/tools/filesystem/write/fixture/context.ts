import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { operations as fixtureOperations } from '@support/tools/filesystem/write/fixture/operations.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import type { TestRuntime } from '@support/test-runtime.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';
import type { WriteFixtureOptions } from '@support/tools/filesystem/write/write-fixture-options.js';

type BaseFixture = SandboxFixture;

/**
 * Creates the sandbox.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @returns The resulting value.
 */
const makeSandbox = async (runtime: Ro<TestRuntime>, root: string): Promise<Sandbox> => {
  const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
  return await factory.create(root);
};

/**
 * Creates the context.
 *
 * @param base The base input.
 * @param options The options input.
 * @returns The resulting value.
 */
const makeContext = (
  base: Ro<BaseFixture>,
  options: Ro<WriteFixtureOptions>,
): Pick<WriteFixture, 'ctx' | 'permission' | 'runtime' | 'sandbox'> => {
  const runtime: Ro<Runtime> = runtimeOverrideSupport.withOverrides(base.runtime, options.runtimeOverrides);
  const sandbox: Ro<Sandbox> = typeof options.sandboxOverrides === 'undefined'
    ? base.sandbox
    : sandboxOverrideSupport.override(base.sandbox, options.sandboxOverrides);
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  const ctx: RunContext = runContextSupport.create({
    ...typeof options.concurrency === 'undefined' ? {} : { concurrency: options.concurrency },
    permission,
    runtime,
    sandbox,
  });
  return {
    ctx,
    permission,
    runtime,
    sandbox,
  };
};

/**
 * Creates the fixture.
 *
 * @param base The base input.
 * @param options The options input.
 * @returns The resulting value.
 */
const makeFixture = (base: Ro<BaseFixture>, options: Ro<WriteFixtureOptions>): WriteFixture => ({
  ...makeContext(base, options),
  ...fixtureOperations.makeInputOperations(base),
  ...fixtureOperations.makeQueryOperations(base),
  root: base.root,
});

/**
 * Shared fixture sandbox context builders.
 */
export const context = {
  makeFixture,
  makeSandbox,
};
