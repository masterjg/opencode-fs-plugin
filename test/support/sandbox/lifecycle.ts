import * as path from 'node:path';
import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { fixtureSetup as sandboxFixtureSetup } from '@support/sandbox/fixture-setup.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

interface OutsideSandboxFixture extends SandboxFixture {
  readonly outsideDir: string;
  readonly outsideFile: string;
}

interface SandboxFactoryFixture {
  readonly factory: CanonicalSandboxFactory;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
}

/**
 * Creates the sandbox.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @returns The resulting value.
 */
const makeSandbox = async function makeSandbox(
  runtime: Ro<TestRuntime>,
  root: string,
): Promise<Sandbox> {
  const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
  return await factory.create(root);
};

/**
 * Handles the with root runtime operation.
 *
 * @param prefix The prefix input.
 * @param run The run input.
 */
const withRootRuntime = async function withRootRuntime(
  prefix: string,
  run: (runtime: Ro<TestRuntime>, root: string) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime): Promise<void> => {
    const root: string = await runtime.createTempRoot(prefix);
    await run(runtime, root);
  });
};

/**
 * Handles the with test sandbox operation.
 *
 * @param run The run input.
 */
const withTestSandbox = async function withTestSandbox(
  run: (
    runtime: Ro<TestRuntime>,
    root: string,
    sandbox: Sandbox,
  ) => Promise<void>,
): Promise<void> {
  await withRootRuntime('fs-sandbox-', async (runtime, root): Promise<void> => {
    const sandbox: Sandbox = await makeSandbox(runtime, root);
    await run(
      runtime,
      root,
      sandbox,
    );
  });
};

/**
 * Handles the with sandbox operation.
 *
 * @param run The run input.
 */
const withSandbox = async function withSandbox(
  run: (fixture: Ro<SandboxFixture>) => void | Promise<void>,
): Promise<void> {
  await withTestSandbox(async (runtime, root, sandbox): Promise<void> => {
    await run(sandboxFixtureSetup.makeFixture(
      runtime,
      root,
      sandbox,
    ));
  });
};

/**
 * Handles the with sandbox outside operation.
 *
 * @param run The run input.
 */
const withSandboxOutside = async function withSandboxOutside(
  run: (fixture: Ro<OutsideSandboxFixture>) => void | Promise<void>,
): Promise<void> {
  await withTestSandbox(async (runtime, root, sandbox): Promise<void> => {
    const outsideDir: string = await runtime.createTempRoot('fs-sandbox-outside-');
    const outsideFile: string = path.join(outsideDir, 'outside.txt');
    await runtime.fs.writeFile(outsideFile, 'outside');
    await run({
      ...sandboxFixtureSetup.makeFixture(
        runtime,
        root,
        sandbox,
      ),
      outsideDir,
      outsideFile,
    });
  });
};

/**
 * Handles the with sandbox factory operation.
 *
 * @param run The run input.
 */
const withSandboxFactory = async function withSandboxFactory(
  run: (fixture: Ro<SandboxFactoryFixture>) => void | Promise<void>,
): Promise<void> {
  await withRootRuntime('fs-sandbox-factory-', async (runtime, root): Promise<void> => {
    const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
    await run({
      factory,
      root,
      runtime,
    });
  });
};

/**
 * Shared sandbox lifecycle wrappers.
 */
export const lifecycle = {
  withRootRuntime,
  withSandbox,
  withSandboxFactory,
  withSandboxOutside,
};
