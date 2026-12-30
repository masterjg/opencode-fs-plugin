import * as path from 'node:path';
import { DeduplicatedEnvFileSourceResolver } from '@/core/environment/deduplicated-env-file-source-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { TrustedCommandPathResolver } from '@/core/environment/trusted-command-path-resolver.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';
import { ValidatedCommandOptionResolver } from '@/core/environment/validated-command-option-resolver.js';

interface CommandOptionFixture {
  readonly ancestor: string;
  readonly inside: string;
  readonly options: ValidatedCommandOptionResolver;
  readonly outside: string;
  readonly outsideFile: string;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly statFailingOptions: ValidatedCommandOptionResolver;
}

/**
 * Creates the resolver.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const makeResolver = (runtime: Ro<Runtime>): ValidatedCommandOptionResolver => {
  const entries = new StrictOptionEntryParser();
  const errors = new ErrnoErrorNormalizer();
  const envFileResolver = new DeduplicatedEnvFileSourceResolver(entries);
  const envVarsResolver = new ValidatedCommandEnvVarsResolver(new ShellEnvNameValidator());
  const pathResolver = new TrustedCommandPathResolver({
    entries,
    errors,
    runtime,
  });
  return new ValidatedCommandOptionResolver({
    envFileResolver,
    envVarsResolver,
    pathResolver,
  });
};

/**
 * Handles the failing stat runtime operation.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const failingStatRuntime = (runtime: Ro<TestRuntime>): Ro<Runtime> => runtimeOverrideSupport
  .overrideRuntime(runtime, {
    /**
     * Handles the stat operation.
     */
    stat: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error('stat failure'), { code: 'EACCES' });
    },
  });

/**
 * Handles the with options operation.
 *
 * @param run The run input.
 */
const withOptions = async (
  run: (fixture: Ro<CommandOptionFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withRootRuntime('fs-command-options-', async (runtime, root): Promise<void> => {
    const outside: string = await runtime.createTempRoot('fs-command-options-outside-');
    const inside: string = path.join(root, 'inside');
    const outsideFile: string = path.join(outside, 'outside-file');
    await runtime.fs.mkdir(inside);
    await runtime.fs.writeFile(outsideFile, 'x');
    await run({
      ancestor: path.dirname(root),
      inside,
      options: makeResolver(runtime),
      outside,
      outsideFile,
      root,
      runtime,
      statFailingOptions: makeResolver(failingStatRuntime(runtime)),
    });
  });
};

/**
 * Shared command-option resolver fixtures.
 */
export const commandOptionSupport = { withOptions };
