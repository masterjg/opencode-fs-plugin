import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { expect } from 'vitest';
import type { IO } from '@/core/contracts/io.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

type BaseFixture = SandboxFixture<Runtime>;

interface TextFixture extends BaseFixture {
  readonly ctx: Ro<RunContext>;
  readonly permission: Ro<RecordingPermissionGate>;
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

/**
 * Creates the fixture.
 *
 * @param base The base input.
 * @returns The resulting value.
 */
const makeFixture = (base: Ro<BaseFixture>): TextFixture => {
  const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
  const { ctx, permission } = runContextSupport.fixture({
    runtime: base.runtime,
    sandbox: base.sandbox,
  });
  return {
    ctx,
    link: base.link,
    permission,
    reader,
    root: base.root,
    runtime: base.runtime,
    sandbox: base.sandbox,
    write: base.write,
  };
};

/**
 * Handles the context with operation.
 *
 * @param fixture The fixture input.
 * @param parts The parts input.
 * @returns The resulting value.
 */
const contextWith = (fixture: Readonly<TextFixture>, parts: Ro<TextContextParts>): TextFixture => {
  const runtime: Ro<Runtime> = parts.runtime ?? fixture.runtime;
  const sandbox: Ro<Sandbox> = parts.sandbox ?? fixture.sandbox;
  const permission: Ro<RecordingPermissionGate> = parts.permission ?? fixture.permission;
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

/**
 * Handles the runtime with operation.
 *
 * @param base The base input.
 * @param parts The parts input.
 * @returns The resulting value.
 */
const runtimeWith = (base: Ro<Runtime>, parts: Ro<RuntimeParts>): Ro<Runtime> => runtimeOverrideSupport.wrap(
  base,
  parts,
);

/**
 * Handles the stdin operation.
 *
 * @param fixture The fixture input.
 * @param value The value input.
 * @returns The resulting value.
 */
const stdin = (fixture: Readonly<TextFixture>, value: string): Ro<AsyncIterable<Buffer>> => fixture.reader.singleChunk(
  Buffer.from(value, 'utf8'),
);

/**
 * Handles the rejects operation.
 *
 * @param tool The tool input.
 * @param fixture The fixture input.
 * @param input The input argument.
 * @param code The code input.
 * @param io The io input.
 */
const rejects = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Readonly<TextFixture>,
  input: NoInfer<Ro<I>>,
  code: string = 'invalid',
  io?: Ro<IO>,
): Promise<void> => {
  await expect(toolInvoker.invoke(
    tool,
    fixture,
    input,
    io ?? {},
  )).rejects.toMatchObject({ code });
};

/**
 * Handles the with text fixture operation.
 *
 * @param run The run input.
 */
const withTextFixture = async (
  run: (fixture: Readonly<TextFixture>) => void | Promise<void>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (base: Ro<BaseFixture>): Promise<void> => {
    await run(makeFixture(base));
  });
};

/**
 * Handles the with header fixture operation.
 *
 * @param run The run input.
 */
const withHeaderFixture = async (
  run: (fixture: Ro<TextFixture>) => void | Promise<void>,
): Promise<void> => {
  await withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    await run(fixture);
  });
};

/**
 * Shared fixtures and tool invocation helpers for text read and transform tests.
 */
export const toolFixtureSupport = {
  contextWith,
  invoke: toolInvoker.invoke,
  rejects,
  runtimeWith,
  stdin,
  text: toolInvoker.text,
  withHeaderFixture,
  withTextFixture,
};
