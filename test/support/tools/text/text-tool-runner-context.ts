import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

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

/**
 * Handles the with gate context operation.
 *
 * @param visitor The visitor input.
 */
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

/**
 * Handles the with context operation.
 *
 * @param visitor The visitor input.
 */
const withContext = async function withContext(visitor: ContextVisitor): Promise<void> {
  await withGateContext(async (ctx, permission, fixture): Promise<void> => {
    await visitor(
      fixture,
      ctx,
      permission,
    );
  });
};

/**
 * Handles the with context only operation.
 *
 * @param visitor The visitor input.
 */
const withContextOnly = async function withContextOnly(visitor: ContextOnlyVisitor): Promise<void> {
  await withGateContext(async (ctx, permission): Promise<void> => {
    await visitor(ctx, permission);
  });
};

/**
 * Handles the seed diff trees operation.
 *
 * @param fixture The fixture input.
 */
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

/**
 * Handles the context for operation.
 *
 * @param runtime The runtime input.
 * @param sandbox The sandbox input.
 * @param permission The permission input.
 * @returns The resulting value.
 */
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

/**
 * Shared context and fixture helpers for text tool runner tests.
 */
export const textToolRunnerContext = {
  contextFor,
  seedDiffTrees,
  withContext,
  withContextOnly,
};
