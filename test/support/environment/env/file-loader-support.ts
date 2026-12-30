import type { Buf } from '@/core/readonly/buf.js';
import { fileFixtureFiles as envFileFixtureFiles } from '@support/environment/env/file-fixture-files.js';
import { fileLoaderFactory as envFileLoaderFactory } from '@support/environment/env/file-loader-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RuntimeEnvFileLoader } from '@/core/environment/env-file/runtime-env-file-loader.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

interface LoaderFixture {
  readonly dir: string;
  readonly link: (name: string, target: string) => Promise<string>;
  readonly loader: RuntimeEnvFileLoader;
  readonly makeDir: (name: string) => Promise<string>;
  readonly openFailingLoader: (code: string) => RuntimeEnvFileLoader;
  readonly parserFailingLoader: () => RuntimeEnvFileLoader;
  readonly write: (
    name: string,
    content: string | Buf,
    mode?: number,
  ) => Promise<string>;
}

/**
 * Creates the fixture.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeFixture = (runtime: Ro<TestRuntime>, dir: string): LoaderFixture => ({
  dir,
  link: envFileFixtureFiles.link(runtime, dir),
  loader: envFileLoaderFactory.makeLoader(runtime),
  makeDir: envFileFixtureFiles.makeDir(runtime, dir),
  openFailingLoader: envFileLoaderFactory.makeOpenFailingLoaderMethod(runtime),
  parserFailingLoader: envFileLoaderFactory.makeParserFailingLoaderMethod(runtime),
  write: envFileFixtureFiles.write(runtime, dir),
});

/**
 * Handles the with loader operation.
 *
 * @param run The run input.
 */
const withLoader = async (
  run: (fixture: Ro<LoaderFixture>) => Promise<void> | void,
): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const dir: string = await runtime.createTempRoot('fs-env-file-');
    await run(makeFixture(runtime, dir));
  });
};

/**
 * Shared env-file loader fixtures and helpers.
 */
export const fileLoaderSupport = { withLoader };
