import { readToolSupport } from '@support/tools/filesystem/read-tool-support.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';

/**
 * Grep test fixture with explicit permission capture and runtime overrides.
 */
interface GrepSupportFixture {
  readonly ctx: Ro<RunContext>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly permission: RecordingPermissionGate;
  readonly root: string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/**
 * Optional per-test runtime overrides for grep fixtures.
 */
interface GrepSupportOptions {
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
}

/**
 * Writes a table of relative file paths and contents into a fixture.
 *
 * @param fixture The fixture input.
 * @param files The files input.
 */
const writeFiles = async (
  fixture: Ro<GrepSupportFixture>,
  files: readonly (readonly [string, string])[],
): Promise<void> => {
  await Promise.all(files.map(
    async (entry: readonly [string, string]): Promise<string> => {
      const [relative, content] = entry;
      return await fixture.write(relative, content);
    },
  ));
};

/**
 * Creates a grep fixture with capture permission gate and optional overrides.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withGrepFixture = async function withGrepFixture(
  run: (fixture: Ro<GrepSupportFixture>) => void | Promise<void>,
  options: Ro<GrepSupportOptions> = {},
): Promise<void> {
  await readToolSupport.withReadToolFixture(async (base): Promise<void> => {
    const runtime: Ro<Runtime> = runtimeOverrideSupport.withOverrides(
      base.runtime,
      options.runtimeOverrides,
    );
    const { ctx, permission } = runContextSupport.fixtureWithRuntime(base, runtime);
    await run({
      ctx,
      link: base.link,
      permission,
      root: base.root,
      write: base.write,
    });
  });
};

/**
 * Shared fixture and invocation helpers for search tool tests.
 */
export const grepSupport = {
  invoke: toolInvoker.invoke,
  text: toolInvoker.text,
  withGrepFixture,
  writeFiles,
};
