import * as path from 'node:path';
import { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import { BoundedEnvFileTextReader } from '@/core/environment/env-file/bounded-env-file-text-reader.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Parser as EnvFileParser } from '@/core/environment/env-file/parser.js';
import type { TextReader as EnvFileTextReader } from '@/core/environment/env-file/text-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeEnvFileLoader } from '@/core/environment/env-file/runtime-env-file-loader.js';
import { runtimeOverrideSupport } from './runtime-override-support.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { StrictEnvFileParser } from '@/core/environment/env-file/strict-env-file-parser.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';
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

const makeParser = (): EnvFileParser => {
  const nameValidator = new ShellEnvNameValidator();
  return new StrictEnvFileParser({
    commandEnvVars: new ValidatedCommandEnvVarsResolver(nameValidator),
    nameValidator,
  });
};

const makeTextReader = (): EnvFileTextReader => new BoundedEnvFileTextReader(
  new BoundedEnvFileBytesReader(),
);

const makeLoader = (
  runtime: Ro<Runtime>,
  parser: Ro<EnvFileParser> = makeParser(),
): RuntimeEnvFileLoader => new RuntimeEnvFileLoader({
  errors: new ErrnoErrorNormalizer(),
  parser,
  runtime,
  textReader: makeTextReader(),
});

const failingOpenRuntime = (runtime: Ro<TestRuntime>, code: string): Ro<Runtime> => runtimeOverrideSupport
  .overrideRuntime(runtime, {
    open: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error('open failure'), { code });
    },
  });

const parserFailing = (): EnvFileParser => ({
  parse: (): Readonly<Record<string, string>> => {
    throw new Error('parser failure');
  },
});

const writeTempFile = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
  content: string | Buf,
  mode?: number,
): Promise<string> => {
  const file: string = path.join(dir, name);
  await runtime.fs.writeFile(
    file,
    content,
    typeof mode === 'undefined' ? {} : { mode },
  );
  return file;
};

const makeTempDir = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
): Promise<string> => {
  const directory: string = path.join(dir, name);
  await runtime.fs.mkdir(directory, { recursive: true });
  return directory;
};

const linkTempFile = async (
  runtime: Ro<TestRuntime>,
  dir: string,
  name: string,
  target: string,
): Promise<string> => {
  const file: string = path.join(dir, name);
  await runtime.fs.symlink(target, file);
  return file;
};

const makeWriteMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (
  name: string,
  content: string | Buf,
  mode?: number,
) => Promise<string> => async (
  name: string,
  content: string | Buf,
  mode?: number,
): Promise<string> => await writeTempFile(
  runtime,
  dir,
  name,
  content,
  mode,
);

const makeDirMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (name: string) => Promise<string> => async (name: string): Promise<string> => await makeTempDir(
  runtime,
  dir,
  name,
);

const makeLinkMethod = (
  runtime: Ro<TestRuntime>,
  dir: string,
): (name: string, target: string) => Promise<string> => async (
  name: string,
  target: string,
): Promise<string> => await linkTempFile(
  runtime,
  dir,
  name,
  target,
);

const makeOpenFailingLoaderMethod = (
  runtime: Ro<TestRuntime>,
): (code: string) => RuntimeEnvFileLoader => (code: string): RuntimeEnvFileLoader => makeLoader(
  failingOpenRuntime(runtime, code),
);

const makeParserFailingLoaderMethod = (
  runtime: Ro<TestRuntime>,
): () => RuntimeEnvFileLoader => (): RuntimeEnvFileLoader => makeLoader(
  runtime,
  parserFailing(),
);

const makeFixture = (runtime: Ro<TestRuntime>, dir: string): LoaderFixture => ({
  dir,
  link: makeLinkMethod(runtime, dir),
  loader: makeLoader(runtime),
  makeDir: makeDirMethod(runtime, dir),
  openFailingLoader: makeOpenFailingLoaderMethod(runtime),
  parserFailingLoader: makeParserFailingLoaderMethod(runtime),
  write: makeWriteMethod(runtime, dir),
});

const withLoader = async (
  run: (fixture: Ro<LoaderFixture>) => Promise<void> | void,
): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const dir: string = await runtime.createTempRoot('fs-env-file-');
    await run(makeFixture(runtime, dir));
  });
};

/** Shared env-file loader fixtures and helpers. */
export const envFileLoaderSupport = { withLoader };
