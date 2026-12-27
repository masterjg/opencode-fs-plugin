import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '@support/chunk-stream.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import type { TestRuntime } from '@support/test-runtime.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';

interface ToolFixture {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

type ContextVisitor = (
  fixture: Ro<ToolFixture>,
  ctx: Ro<RunContext>,
  permission: Ro<RecordingPermissionGate>,
) => void | Promise<void>;

type ContextOnlyVisitor = (
  ctx: Ro<RunContext>,
  permission: Ro<RecordingPermissionGate>,
) => void | Promise<void>;

const withContext = async function withContext(visitor: ContextVisitor): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const permission = new RecordingPermissionGate();
    const ctx = runContextSupport.create({
      permission,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    await visitor(
      fixture,
      ctx,
      permission,
    );
  });
};

const withContextOnly = async function withContextOnly(visitor: ContextOnlyVisitor): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const permission = new RecordingPermissionGate();
    const ctx = runContextSupport.create({
      permission,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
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

const runTool = async function runTool<I>(
  tool: Ro<ToolSpec<I>>,
  ctx: Ro<RunContext>,
  input: Ro<I>,
  stdin?: Ro<AsyncIterable<Buffer>>,
): Promise<ToolResult> {
  return await tool.run(
    ctx,
    input,
    typeof stdin === 'undefined' ? {} : { stdin },
  );
};

const stdinText = function stdinText(value: string): AsyncIterable<Buffer> {
  return chunkStream([Buffer.from(value)]);
};

const streamChunks = function streamChunks(parts: readonly Buf[]): AsyncIterable<Buffer> {
  return chunkStream(parts);
};

const textOf = function textOf(result: Ro<ToolResult>): string {
  return result.stdout.toString('utf8');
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

/** Shared fixtures and helpers for text-b tool unit tests. */
export const textToolSupport = {
  contextFor,
  makeReader,
  run: runTool,
  seedDiffTrees,
  stdin: stdinText,
  streamChunks,
  text: textOf,
  withContext,
  withContextOnly,
};
