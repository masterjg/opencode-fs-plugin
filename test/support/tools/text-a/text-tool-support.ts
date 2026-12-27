import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

const EMPTY_IO: Ro<IO> = {};

interface BaseFixture {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface TextFixture extends BaseFixture {
  readonly ctx: Ro<RunContext>;
  readonly permission: RecordingPermissionGate;
  readonly reader: BufferedStreamReader;
}

interface TextContextParts {
  readonly permission?: RecordingPermissionGate;
  readonly runtime?: Ro<Runtime>;
  readonly sandbox?: Ro<Sandbox>;
  readonly signal?: Ro<AbortSignal>;
}

interface RuntimeParts {
  readonly clearTimeout?: Runtime['clearTimeout'];
  readonly fs?: Runtime['fs'];
  readonly now?: Runtime['now'];
  readonly setTimeout?: Runtime['setTimeout'];
}

const makeFixture = (base: Ro<BaseFixture>): TextFixture => {
  const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
  const permission = new RecordingPermissionGate();
  const ctx = runContextSupport.create({
    permission,
    runtime: base.runtime,
    sandbox: base.sandbox,
  });
  return {
    ctx,
    permission,
    reader,
    root: base.root,
    runtime: base.runtime,
    sandbox: base.sandbox,
    write: base.write,
  };
};

const contextWith = (fixture: Ro<TextFixture>, parts: Ro<TextContextParts>): TextFixture => {
  const runtime: Ro<Runtime> = parts.runtime ?? fixture.runtime;
  const sandbox: Ro<Sandbox> = parts.sandbox ?? fixture.sandbox;
  const permission: RecordingPermissionGate = parts.permission ?? fixture.permission;
  const ctx = runContextSupport.create({
    permission,
    runtime,
    sandbox,
    ...typeof parts.signal === 'undefined' ? {} : { signal: parts.signal },
  });
  return {
    ...fixture,
    ctx,
    permission,
    runtime,
    sandbox,
  };
};

const runtimeWith = (base: Ro<Runtime>, parts: Ro<RuntimeParts>): Ro<Runtime> => ({
  clearTimeout: parts.clearTimeout ?? ((handle: Ro<NodeJS.Timeout | undefined>): void => {
    base.clearTimeout(handle);
  }),
  env: base.env,
  fetch: base.fetch,
  fs: parts.fs ?? base.fs,
  homedir: (): string => base.homedir(),
  now: parts.now ?? ((): number => base.now()),
  randomBytes: (size: number): Buffer => base.randomBytes(size),
  setTimeout: parts.setTimeout ?? ((callback: () => void, ms?: number): NodeJS.Timeout => base.setTimeout(
    callback,
    ms,
  )),
  tmpdir: (): string => base.tmpdir(),
  umask: (): number => base.umask(),
});

const stdin = (fixture: Ro<TextFixture>, value: string): Ro<AsyncIterable<Buffer>> => fixture.reader.singleChunk(
  Buffer.from(value, 'utf8'),
);

const invoke = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Ro<TextFixture>,
  input: Ro<I>,
  io?: Ro<IO>,
): Promise<ToolResult> => await tool.run(
  fixture.ctx,
  input,
  io ?? EMPTY_IO,
);

const text = (result: Ro<ToolResult>): string => result.stdout.toString('utf8');

const withTextFixture = async (
  run: (fixture: Ro<TextFixture>) => void | Promise<void>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base: Ro<BaseFixture>): Promise<void> => {
    await run(makeFixture(base));
  });
};

/** Shared fixtures and tool invocation helpers for text-a tool tests. */
export const textToolSupport = {
  contextWith,
  invoke,
  runtimeWith,
  stdin,
  text,
  withTextFixture,
};
