import type { IO } from '@/core/contracts/io.js';
import { readToolSupport } from '@support/tools/fs-read/read-tool-support.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

/** Grep test fixture with explicit permission capture and runtime overrides. */
interface GrepSupportFixture {
  readonly ctx: Ro<RunContext>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly permission: RecordingPermissionGate;
  readonly root: string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Optional per-test runtime overrides for grep fixtures. */
interface GrepSupportOptions {
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
}

/** Invokes a tool through the fixture context and optional stdin. */
const invoke = async function invoke<I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Ro<GrepSupportFixture>,
  input: Ro<I>,
  io: Ro<IO> = {},
): Promise<ToolResult> => await tool.run(fixture.ctx, input, io);

/** Decodes a tool result buffer as UTF-8 text. */
const text = function text(result: Ro<ToolResult>): string {
  return result.stdout.toString('utf8');
};

/** Creates a grep fixture with capture permission gate and optional overrides. */
const withGrepFixture = async function withGrepFixture(
  run: (fixture: Ro<GrepSupportFixture>) => void | Promise<void>,
  options: Ro<GrepSupportOptions> = {},
): Promise<void> {
  await readToolSupport.withReadToolFixture(async (base): Promise<void> => {
    const overrides: Readonly<Record<string, unknown>> | undefined = options.runtimeOverrides;
    const runtime: Ro<Runtime> = typeof overrides === 'undefined'
      ? base.runtime
      : runtimeOverrideSupport.overrideRuntime(base.runtime, overrides);
    const permission = new RecordingPermissionGate();
    const ctx: RunContext = runContextSupport.create({
      permission,
      runtime,
      sandbox: base.sandbox,
    });
    await run({
      ctx,
      link: base.link,
      permission,
      root: base.root,
      write: base.write,
    });
  });
};

/** Shared fixture and invocation helpers for fs-read tool tests. */
export const grepSupport = {
  invoke,
  text,
  withGrepFixture,
};
