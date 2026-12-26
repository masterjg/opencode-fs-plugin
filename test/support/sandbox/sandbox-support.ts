import * as path from 'node:path';
import { DefaultErrorNormalizer } from '@/core/support/errors/default-error-normalizer.js';
import { DefaultSandboxFactory } from '@/core/sandbox/default-sandbox-factory.js';
import type { Dirent } from 'node:fs';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

/** Sandbox fixture with seeded file and link helpers. */
export interface SandboxFixture {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Sandbox;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Sandbox fixture plus a sibling outside directory and file. */
export interface OutsideSandboxFixture extends SandboxFixture {
  readonly outsideDir: string;
  readonly outsideFile: string;
}

/** Factory fixture with an isolated runtime and temporary root. */
export interface SandboxFactoryFixture {
  readonly factory: DefaultSandboxFactory;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
}

const makeSandbox = async function makeSandbox(
  runtime: Ro<TestRuntime>,
  root: string,
): Promise<Sandbox> {
  const factory = new DefaultSandboxFactory(runtime, new DefaultErrorNormalizer());
  return await factory.create(root);
};

/** Runs a callback with a fresh test runtime and a temporary root directory. */
export const withRootRuntime = async function withRootRuntime(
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
  runtime: Ro<TestRuntime>,
  dir: string,
  relative: string,
  content: string,
): Promise<string> {
  const full: string = path.join(dir, relative);
  await runtime.fs.mkdir(path.dirname(full), { recursive: true });
  await runtime.fs.writeFile(full, content);
  return full;
};

/** Builds a file-writing helper bound to one fixture directory. */
export const makeWriter = function makeWriter(
  runtime: Ro<TestRuntime>,
  dir: string,
): (relative: string, content?: string) => Promise<string> {
  return async (relative: string, content: string = 'x'): Promise<string> => await writeFileAt(
    runtime,
    dir,
    relative,
    content,
  );
};

const makeFixture = function makeFixture(
  runtime: Ro<TestRuntime>,
  root: string,
  sandbox: Sandbox,
): SandboxFixture {
  return {
    link: async (relative: string, target: string): Promise<string> => {
      const full: string = path.join(root, relative);
      await runtime.fs.symlink(target, full);
      return full;
    },
    root,
    runtime,
    sandbox,
    write: makeWriter(runtime, root),
  };
};

/** Extracts entry names from a readdir result. */
export const entryNames = (entries: Ro<readonly Dirent[]>): string[] => entries.map(
  (entry: Ro<Dirent>): string => entry.name,
);

/** Runs a test with a sandbox rooted at a fresh temporary directory. */
export const withSandbox = async function withSandbox(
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

/** Runs a test with a sandbox and a sibling outside fixture directory. */
export const withSandboxOutside = async function withSandboxOutside(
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

/** Runs a test with a sandbox factory and temporary root. */
export const withSandboxFactory = async function withSandboxFactory(
  run: (fixture: Ro<SandboxFactoryFixture>) => void | Promise<void>,
): Promise<void> {
  await withRootRuntime('fs-sandbox-factory-', async (runtime, root): Promise<void> => {
    const factory = new DefaultSandboxFactory(runtime, new DefaultErrorNormalizer());
    await run({
      factory,
      root,
      runtime,
    });
  });
};
