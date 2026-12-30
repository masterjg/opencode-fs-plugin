import type { Input as MktempInput } from '@/tools/filesystem/create/mktemp/input.js';
import { MktempTool } from '@/tools/filesystem/create/mktemp-tool.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Optional overrides for one mktemp fixture run.
 */
interface MktempFixtureOptions {
  readonly randomBytes?: (size: number) => Buffer;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
  readonly tmpdir?: string;
}

/**
 * Runtime construction options for one mktemp fixture run.
 */
interface MktempRuntimeOptions {
  readonly randomBytes?: (size: number) => Buffer;
  readonly tmpdir: string;
}

/**
 * Fixture values exposed to mktemp unit tests.
 */
interface MktempFixture {
  readonly ctx: Ro<RunContext>;
  readonly permission: RecordingPermissionGate;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly tmpdir: string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/**
 * Builds a runtime wrapper with optional randomness and tmpdir overrides.
 *
 * @param base The base input.
 * @param options The options input.
 * @returns The resulting value.
 */
const makeRuntime = (
  base: Ro<Runtime>,
  options: Ro<MktempRuntimeOptions>,
): Ro<Runtime> => runtimeOverrideSupport.wrap(base, {
  ...typeof options.randomBytes === 'undefined' ? {} : { randomBytes: options.randomBytes },

  /**
   * Handles the tmpdir operation.
   *
   * @returns The resulting value.
   */
  tmpdir: (): string => options.tmpdir,
});

/**
 * Runs a callback with an isolated mktemp fixture.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withMktempFixture = async (
  run: (fixture: Ro<MktempFixture>) => void | Promise<void>,
  options: Ro<MktempFixtureOptions> = {},
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    const fsRuntime: Ro<Runtime> = runtimeOverrideSupport.withOverrides(
      base.runtime,
      options.runtimeOverrides,
    );
    const tmpdir: string = options.tmpdir ?? base.root;
    const runtime: Ro<Runtime> = makeRuntime(fsRuntime, {
      ...typeof options.randomBytes === 'undefined' ? {} : { randomBytes: options.randomBytes },
      tmpdir,
    });
    const { ctx, permission } = runContextSupport.fixtureWithRuntime(base, runtime);
    await run({
      ctx,
      permission,
      root: base.root,
      runtime,
      tmpdir,
      write: base.write,
    });
  });
};

/**
 * Invokes the mktemp tool with a fixture context.
 *
 * @param fixture The fixture input.
 * @param input The input argument.
 * @returns The resulting value.
 */
const invoke = async (
  fixture: Ro<MktempFixture>,
  input: Ro<MktempInput>,
): Promise<ToolResult> => await toolInvoker.invoke(
  new MktempTool(),
  fixture,
  input,
);

/**
 * Shared mktemp fixtures and invocation helpers.
 */
export const mktempSupport = {
  invoke,
  text: toolInvoker.text,
  withMktempFixture,
};
