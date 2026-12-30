import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { context as fixtureContext } from '@support/tools/filesystem/write/fixture/context.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { TestRuntime } from '@support/test-runtime.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';
import type { WriteFixtureOptions } from '@support/tools/filesystem/write/write-fixture-options.js';
import { toolBinder as writeToolBinder } from '@support/tools/filesystem/write/tool-binder.js';

const PERMISSION_MASK = 4096;

/**
 * Handles the with env fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withEnvFixture = async (
  run: (fixture: Ro<WriteFixture>) => void | Promise<void>,
  options: Ro<WriteFixtureOptions>,
): Promise<void> => {
  const temp: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-write-env-'));
  const root: string = path.join(temp, 'root');
  await fs.mkdir(root);
  const runtime = new TestRuntime(options.env?.(root) ?? {});
  runtime.addCleanup(async (): Promise<void> => {
    await fs.rm(temp, {
      force: true,
      recursive: true,
    });
  });
  try {
    const sandbox: Sandbox = await fixtureContext.makeSandbox(runtime, root);
    await run(fixtureContext.makeFixture({
      link: sandboxSupport.makeLink(runtime, root),
      root,
      runtime,
      sandbox,
      write: sandboxSupport.makeWriter(runtime, root),
    }, options));
  } finally {
    await runtime.dispose();
  }
};

/**
 * Handles the seed alpha operation.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const seedAlpha = async (fixture: Ro<WriteFixture>): Promise<string> => await fixture.write('alpha.txt', 'alpha');

/**
 * Handles the rejects operation.
 *
 * @param tool The tool input.
 * @param fixture The fixture input.
 * @param input The input argument.
 * @param code The code input.
 */
const rejects = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Ro<WriteFixture>,
  input: NoInfer<Ro<I>>,
  code: string,
): Promise<void> => await writeToolBinder.bind(fixture, tool).rejects(input, code);

type FixtureRun = (fixture: Ro<WriteFixture>) => void | Promise<void>;

/**
 * Handles the with write fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withWriteFixture = async (
  run: FixtureRun,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => {
  if (typeof options.env !== 'undefined') {
    await withEnvFixture(run, options);
    return;
  }
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    await run(fixtureContext.makeFixture(base, options));
  });
};

/**
 * Handles the with alpha fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withAlphaFixture = async (
  run: FixtureRun,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => {
  await withWriteFixture(async (fixture): Promise<void> => {
    await seedAlpha(fixture);
    await run(fixture);
  }, options);
};

/**
 * Handles the rejects in alpha operation.
 *
 * @param tool The tool input.
 * @param input The input argument.
 * @param code The code input.
 * @param options The options input.
 */
const rejectsInAlpha = async <I>(
  tool: Ro<ToolSpec<I>>,
  input: NoInfer<Ro<I>>,
  code: string,
  options: Ro<WriteFixtureOptions> = {},
): Promise<void> => await withAlphaFixture(async (fixture): Promise<void> => {
  await rejects(
    tool,
    fixture,
    input,
    code,
  );
}, options);

/**
 * Shared fixture, context, and invocation helpers for filesystem write tool tests.
 */
export const support = {
  bind: writeToolBinder.bind,
  invoke: toolInvoker.invoke,

  /**
   * Handles the mode operation.
   *
   * @param fixture The fixture input.
   * @param relative The relative input.
   * @returns The resulting value.
   */
  mode: async (fixture: Ro<WriteFixture>, relative: string): Promise<number> => (await fixture.stat(relative)).mode
    % PERMISSION_MASK,
  rejects,
  rejectsInAlpha,
  text: toolInvoker.text,
  withAlpha: withAlphaFixture,
  withWriteFixture,
};
