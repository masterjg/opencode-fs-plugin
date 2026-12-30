import { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import { BoundedEnvFileTextReader } from '@/core/environment/env-file/bounded-env-file-text-reader.js';
import type { Parser as EnvFileParser } from '@/core/environment/env-file/parser.js';
import type { TextReader as EnvFileTextReader } from '@/core/environment/env-file/text-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeEnvFileLoader } from '@/core/environment/env-file/runtime-env-file-loader.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { StrictEnvFileParser } from '@/core/environment/env-file/strict-env-file-parser.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

/**
 * Handles the failing open runtime operation.
 *
 * @param runtime The runtime input.
 * @param code The code input.
 * @returns The resulting value.
 */
const failingOpenRuntime = (runtime: Ro<TestRuntime>, code: string): Ro<Runtime> => runtimeOverrideSupport
  .overrideRuntime(runtime, {
    /**
     * Opens the configured value.
     */
    open: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error('open failure'), { code });
    },
  });

/**
 * Creates the parser.
 *
 * @returns The resulting value.
 */
const makeParser = (): EnvFileParser => {
  const nameValidator = new ShellEnvNameValidator();
  return new StrictEnvFileParser({
    commandEnvVars: new ValidatedCommandEnvVarsResolver(nameValidator),
    nameValidator,
  });
};

/**
 * Creates the text reader.
 *
 * @returns The resulting value.
 */
const makeTextReader = (): EnvFileTextReader => new BoundedEnvFileTextReader(
  new BoundedEnvFileBytesReader(),
);

/**
 * Creates the loader.
 *
 * @param runtime The runtime input.
 * @param parser The parser input.
 * @returns The resulting value.
 */
const makeLoader = (
  runtime: Ro<Runtime>,
  parser: Ro<EnvFileParser> = makeParser(),
): RuntimeEnvFileLoader => new RuntimeEnvFileLoader({
  errors: new ErrnoErrorNormalizer(),
  parser,
  runtime,
  textReader: makeTextReader(),
});

/**
 * Handles the parser failing operation.
 *
 * @returns The resulting value.
 */
const parserFailing = (): EnvFileParser => ({
  /**
   * Parses the configured value.
   */
  parse: (): Readonly<Record<string, string>> => {
    throw new Error('parser failure');
  },
});

/**
 * Creates the open failing loader method.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const makeOpenFailingLoaderMethod = (
  runtime: Ro<TestRuntime>,
): (code: string) => RuntimeEnvFileLoader => (code: string): RuntimeEnvFileLoader => makeLoader(
  failingOpenRuntime(runtime, code),
);

/**
 * Creates the parser failing loader method.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const makeParserFailingLoaderMethod = (
  runtime: Ro<TestRuntime>,
): () => RuntimeEnvFileLoader => (): RuntimeEnvFileLoader => makeLoader(
  runtime,
  parserFailing(),
);

/**
 * Shared env-file loader factories for fixtures.
 */
export const fileLoaderFactory = {
  failingOpenRuntime,
  makeLoader,
  makeOpenFailingLoaderMethod,
  makeParser,
  makeParserFailingLoaderMethod,
  makeTextReader,
};
