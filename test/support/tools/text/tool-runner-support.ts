import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '@support/chunk-stream.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { expect } from 'vitest';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

type ToolFixture = SandboxFixture;

type ContextVisitor = (
  fixture: Ro<ToolFixture>,
  ctx: Ro<RunContext>,
  permission: Ro<RecordingPermissionGate>,
) => void | Promise<void>;

type ContextOnlyVisitor = (
  ctx: Ro<RunContext>,
  permission: Ro<RecordingPermissionGate>,
) => void | Promise<void>;

const withGateContext = async function withGateContext(
  visitor: (
    ctx: Ro<RunContext>,
    permission: Ro<RecordingPermissionGate>,
    fixture: Ro<ToolFixture>,
  ) => void | Promise<void>,
): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const { ctx, permission } = runContextSupport.fixture({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    await visitor(
      ctx,
      permission,
      fixture,
    );
  });
};

const withContext = async function withContext(visitor: ContextVisitor): Promise<void> {
  await withGateContext(async (ctx, permission, fixture): Promise<void> => {
    await visitor(
      fixture,
      ctx,
      permission,
    );
  });
};

const withContextOnly = async function withContextOnly(visitor: ContextOnlyVisitor): Promise<void> {
  await withGateContext(async (ctx, permission): Promise<void> => {
    await visitor(ctx, permission);
  });
};

const seedDiffTrees = async function seedDiffTrees(fixture: Ro<ToolFixture>): Promise<void> {
  await fixture.write('left/diff.txt', 'a\n');
  await fixture.write('right/diff.txt', 'b\n');
  await fixture.write('left/same.txt', 'same');
  await fixture.write('right/same.txt', 'same');
  await fixture.write('left/only.txt', 'l');
  await fixture.write('right/rightonly.txt', 'r');
  await fixture.write('left/kind', 'file');
  await fixture.write('right/kind/child.txt', 'y');
  await fixture.write('left/nest/a.txt', '1');
  await fixture.write('right/nest/a.txt', '2');
  await fixture.write('left/ignored.txt', 'i');
  await fixture.write('right/ignored.txt', 'j');
  await fixture.write('eqleft/x.txt', 'x');
  await fixture.write('eqright/x.txt', 'x');
};

const rejectsTool = async function rejectsTool<I>(
  tool: Ro<ToolSpec<I>>,
  ...args: readonly [
    ctx: Ro<RunContext>,
    input: NoInfer<Ro<I>>,
    code?: string,
    stdin?: Ro<AsyncIterable<Buffer>>,
  ]
): Promise<void> {
  const [
    ctx,
    input,
    code,
    stdin,
  ] = args;
  const expected: string = typeof code === 'undefined' ? 'invalid' : code;
  await expect(toolInvoker.invoke(
    tool,
    { ctx },
    input,
    typeof stdin === 'undefined' ? {} : { stdin },
  )).rejects.toMatchObject({ code: expected });
};

const stdinText = function stdinText(value: string): AsyncIterable<Buffer> {
  return chunkStream([Buffer.from(value)]);
};

const streamChunks = function streamChunks(parts: readonly Buf[]): AsyncIterable<Buffer> {
  return chunkStream(parts);
};

const makeReader = function makeReader(): BufferedStreamReader {
  return new BufferedStreamReader(new ErrnoErrorNormalizer());
};

const contextFor = function contextFor(
  runtime: Ro<Runtime>,
  sandbox: Ro<Sandbox>,
  permission: Ro<RecordingPermissionGate> = new RecordingPermissionGate(),
): RunContext {
  return runContextSupport.create({
    permission,
    runtime,
    sandbox,
  });
};

/** Shared fixtures and helpers for text transform and compare tool tests. */
export const toolRunnerSupport = {
  contextFor,
  makeReader,
  rejects: rejectsTool,
  run: async <I>(
    tool: Ro<ToolSpec<I>>,
    ctx: Ro<RunContext>,
    input: NoInfer<Ro<I>>,
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<ToolResult> => await toolInvoker.invoke(
    tool,
    { ctx },
    input,
    typeof stdin === 'undefined' ? {} : { stdin },
  ),
  seedDiffTrees,
  stdin: stdinText,
  streamChunks,
  text: toolInvoker.text,
  withContext,
  withContextOnly,
};
