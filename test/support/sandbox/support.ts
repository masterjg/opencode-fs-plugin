import * as path from 'node:path';
import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import type { Dirent } from 'node:fs';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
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

const makeSandbox = async function makeSandbox(
  runtime: Ro<TestRuntime>,
  root: string,
): Promise<Sandbox> {
  const factory = new CanonicalSandboxFactory(runtime, new ErrnoErrorNormalizer());
  return await factory.create(root);
};

const withRootRuntime = async function withRootRuntime(
  prefix: string,
  run: (runtime: Ro<TestRuntime>, root: string) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime): Promise<void> => {
    const root: string = await runtime.createTempRoot(prefix);
    await run(runtime, root);
  });
};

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

const writeFileAt = async function writeFileAt(
  runtime: Ro<Runtime>,
  dir: string,
  relative: string,
  content: string,
): Promise<string> {
  const full: string = path.join(dir, relative);
  await runtime.fs.mkdir(path.dirname(full), { recursive: true });
  await runtime.fs.writeFile(full, content);
  return full;
};

const makeWriter = function makeWriter(
  runtime: Ro<Runtime>,
  dir: string,
): (relative: string, content?: string) => Promise<string> {
  return async (relative: string, content: string = 'x'): Promise<string> => await writeFileAt(
    runtime,
    dir,
    relative,
    content,
  );
};

const makeMkdir = function makeMkdir(
  runtime: Ro<Runtime>,
  dir: string,
): (relative: string) => Promise<string> {
  return async (relative: string): Promise<string> => {
    const target: string = path.join(dir, relative);
    await runtime.fs.mkdir(target, { recursive: true });
    return target;
  };
};

const makeLink = function makeLink(
  runtime: Ro<Runtime>,
  root: string,
): (relative: string, target: string) => Promise<string> {
  return async (relative: string, target: string): Promise<string> => {
    const full: string = path.join(root, relative);
    await runtime.fs.symlink(target, full);
    return full;
  };
};

const makeFixture = function makeFixture(
  runtime: Ro<TestRuntime>,
  root: string,
  sandbox: Sandbox,
): SandboxFixture {
  return {
    link: makeLink(runtime, root),
    root,
    runtime,
    sandbox,
    write: makeWriter(runtime, root),
  };
};

const entryNames = (entries: Ro<readonly Dirent[]>): string[] => entries.map(
  (entry: Ro<Dirent>): string => entry.name,
);

const withSandbox = async function withSandbox(
  run: (fixture: Ro<SandboxFixture>) => void | Promise<void>,
): Promise<void> {
  await withTestSandbox(async (runtime, root, sandbox): Promise<void> => {
    await run(makeFixture(
      runtime,
      root,
      sandbox,
    ));
  });
};

const withSandboxOutside = async function withSandboxOutside(
  run: (fixture: Ro<OutsideSandboxFixture>) => void | Promise<void>,
): Promise<void> {
  await withTestSandbox(async (runtime, root, sandbox): Promise<void> => {
    const outsideDir: string = await runtime.createTempRoot('fs-sandbox-outside-');

    const outsideFile: string = path.join(outsideDir, 'outside.txt');
    await runtime.fs.writeFile(outsideFile, 'outside');
    await run({
      ...makeFixture(
        runtime,
        root,
        sandbox,
      ),
      outsideDir,
      outsideFile,
    });
  });
};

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

/** Shared sandbox test fixtures and lifecycle wrappers. */
export const support = {
  entryNames,
  makeLink,
  makeMkdir,
  makeWriter,
  withRootRuntime,
  withSandbox,
  withSandboxFactory,
  withSandboxOutside,
};
