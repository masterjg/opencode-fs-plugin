import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

interface ReadToolFixture extends SandboxFixture<Runtime> {
  readonly ctx: Ro<RunContext>;
  readonly errors: ErrorNormalizer;
}

/**
 * Handles the with read tool fixture operation.
 *
 * @param run The run input.
 */
const withReadToolFixture = async function withReadToolFixture(
  run: (fixture: Ro<ReadToolFixture>) => void | Promise<void>,
): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await run({
      ctx: runContextSupport.create({
        runtime: fixture.runtime,
        sandbox: fixture.sandbox,
      }),
      errors: new ErrnoErrorNormalizer(),
      link: fixture.link,
      root: fixture.root,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
      write: fixture.write,
    });
  });
};

/**
 * Shared fixtures for fs read tool unit tests.
 */
export const readToolSupport = { withReadToolFixture };
