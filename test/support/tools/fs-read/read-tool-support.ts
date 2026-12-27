import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';

interface ReadToolFixture {
  readonly ctx: Ro<RunContext>;
  readonly errors: ErrorNormalizer;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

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

/** Shared fixtures for fs read tool unit tests. */
export const readToolSupport = { withReadToolFixture };
