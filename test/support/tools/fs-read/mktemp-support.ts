import type { MktempInput } from '@/tools/mktemp/mktemp-input.js';
import { MktempTool } from '@/tools/mktemp-tool.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Optional overrides for one mktemp fixture run. */
interface MktempFixtureOptions {
  readonly randomBytes?: (size: number) => Buffer;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
  readonly tmpdir?: string;
}

/** Runtime construction options for one mktemp fixture run. */
interface MktempRuntimeOptions {
  readonly randomBytes?: (size: number) => Buffer;
  readonly tmpdir: string;
}

/** Fixture values exposed to mktemp unit tests. */
interface MktempFixture {
  readonly ctx: Ro<RunContext>;
  readonly permission: RecordingPermissionGate;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly tmpdir: string;
}

/** Builds a runtime wrapper with optional randomness and tmpdir overrides. */
const makeRuntime = (
  base: Ro<Runtime>,
  options: Ro<MktempRuntimeOptions>,
): Ro<Runtime> => ({
  clearTimeout: (handle: Ro<NodeJS.Timeout | undefined>): void => base.clearTimeout(handle),
  env: base.env,
  fetch: base.fetch,
  fs: base.fs,
  homedir: (): string => base.homedir(),
  now: (): number => base.now(),
  randomBytes: (size: number): Buffer => typeof options.randomBytes === 'undefined'
    ? base.randomBytes(size)
    : options.randomBytes(size),
  setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => base.setTimeout(callback, ms),
  tmpdir: (): string => options.tmpdir,
  umask: (): number => base.umask(),
});

/** Runs a callback with an isolated mktemp fixture. */
const withMktempFixture = async (
  run: (fixture: Ro<MktempFixture>) => void | Promise<void>,
  options: Ro<MktempFixtureOptions> = {},
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base): Promise<void> => {
    const fsRuntime: Ro<Runtime> = typeof options.runtimeOverrides === 'undefined'
      ? base.runtime
      : runtimeOverrideSupport.overrideRuntime(base.runtime, options.runtimeOverrides);
    const tmpdir: string = options.tmpdir ?? base.root;
    const runtime: Ro<Runtime> = makeRuntime(fsRuntime, {
      ...typeof options.randomBytes === 'undefined' ? {} : { randomBytes: options.randomBytes },
      tmpdir,
    });
    const permission: RecordingPermissionGate = new RecordingPermissionGate();
    const ctx: RunContext = runContextSupport.create({
      permission,
      runtime,
      sandbox: base.sandbox,
    });
    await run({
      ctx,
      permission,
      root: base.root,
      runtime,
      tmpdir,
    });
  });
};

/** Invokes the mktemp tool with a fixture context. */
const invoke = async (
  fixture: Ro<MktempFixture>,
  input: Ro<MktempInput>,
): Promise<ToolResult> => await new MktempTool().run(fixture.ctx, input, {});

/** Decodes a tool result's stdout as UTF-8 text. */
const text = (result: Ro<ToolResult>): string => result.stdout.toString('utf8');

/** Shared mktemp fixtures and invocation helpers. */
export const mktempSupport = { invoke, text, withMktempFixture };
