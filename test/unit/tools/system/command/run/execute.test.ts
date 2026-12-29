import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import type { Preparer as CommandPreparer } from '@/tools/system/command/execution/preparer.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import type { ResultBuilder as CommandResultBuilder } from '@/tools/system/command/execution/result-builder.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { ExecuteCommand } from '@/tools/system/command/execution/execute-command.js';
import type { InputDataResolver } from '@/tools/system/command/surface/input-data-resolver.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';

const DEFAULT_TIMEOUT_MS = 120_000;
const EXPLICIT_TIMEOUT_MS = 500;

const defaultResult: CommandResult = {
  metadata: { ok: true },
  stdout: Buffer.from('result'),
};

type CaptureCallback = (
  ctx: Ro<RunContext>,
  base: Ro<Omit<CagedInput, 'network'>>,
  network: Ro<NetworkApprovals>,
) => void;

const preparedAt = (tempDir: string): PreparedCagedCommand => commandFixtures.prepared({
  args: ['arg'],
  command: 'cmd',
  tempDir,
});

const proxyAttempt = (): NetworkAttempt => ({
  mode: 'proxy',
  outcome: commandFixtures.outcome(),
});

const attemptsOf = (
  attempt: NetworkAttempt,
  onCapture?: CaptureCallback,
): AttemptSequence => ({
  run: async (ctx, base, network): Promise<NetworkAttempt> => {
    await Promise.resolve();
    if (typeof onCapture !== 'undefined') {
      onCapture(
        ctx,
        base,
        network,
      );
    }
    return attempt;
  },
});

const inputOf = (data: Buf | undefined): InputDataResolver => ({
  resolve: async (): Promise<Buf | undefined> => {
    await Promise.resolve();
    return data;
  },
});

const preparerOf = (prepared: PreparedCagedCommand): CommandPreparer => ({
  prepare: async (): Promise<PreparedCagedCommand> => {
    await Promise.resolve();
    return prepared;
  },
});

const resultOf = (
  onReport?: (report: Ro<CommandReport>) => void,
): CommandResultBuilder => ({
  build: (report): CommandResult => {
    if (typeof onReport !== 'undefined') {
      onReport(report);
    }
    return defaultResult;
  },
});

it('prepares, executes, and cleans up a command call', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const tempDir: string = path.join(root, 'temp');
    await ctx.runtime.fs.mkdir(tempDir);
    const prepared = preparedAt(tempDir);
    const executor = new ExecuteCommand({
      attempts: attemptsOf(proxyAttempt()),
      input: inputOf(Buffer.from('stdin')),
      preparer: preparerOf(prepared),
      result: resultOf(),
    });
    const result = await executor.execute(
      ctx,
      { command: 'cmd' },
      {},
    );
    expect(result).toBe(defaultResult);
    await expect(ctx.runtime.fs.stat(tempDir)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

it('forwards base, network, and report data to collaborators', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const prepared = preparedAt(path.join(root, 'temp'));
    let seenBase: Ro<Omit<CagedInput, 'network'>> | undefined;
    let seenReport: Ro<CommandReport> | undefined;
    const executor = new ExecuteCommand({
      attempts: attemptsOf(proxyAttempt(), (innerCtx, base, network): void => {
        expect(innerCtx).toBe(ctx);
        expect(network).toBe(prepared.network);
        seenBase = base;
      }),
      input: inputOf(Buffer.from('stdin')),
      preparer: preparerOf(prepared),
      result: resultOf((report): void => {
        seenReport = report;
      }),
    });
    await executor.execute(
      ctx,
      { command: 'cmd' },
      {},
    );
    expect(seenBase).toMatchObject({ timeoutMs: DEFAULT_TIMEOUT_MS });
    expect(seenReport).toMatchObject({
      attempt: { mode: 'proxy' },
      network: prepared.network,
    });
  });
});
it('honors explicit timeout and absent input data', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const tempDir: string = path.join(root, 'temp');
    const prepared = preparedAt(tempDir);
    let seenBase: Ro<Omit<CagedInput, 'network'>> | undefined;
    const executor = new ExecuteCommand({
      attempts: attemptsOf({ mode: 'disabled', outcome: commandFixtures.outcome() }, (innerCtx, base): void => {
        expect(innerCtx).toBe(ctx);
        seenBase = base;
      }),
      input: inputOf(NO_VALUE),
      preparer: preparerOf(prepared),
      result: resultOf(),
    });
    await executor.execute(ctx, {
      command: 'cmd',
      timeoutMs: EXPLICIT_TIMEOUT_MS,
    }, {});
    expect(seenBase).toMatchObject({ timeoutMs: EXPLICIT_TIMEOUT_MS });
    expect(seenBase?.input).toBeUndefined();
  });
});

it('swallows cleanup failures after execution', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const overridden = runtimeOverrideSupport.overrideRuntime(ctx.runtime, {
      rm: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('rm failed');
      },
    });
    const executor = new ExecuteCommand({
      attempts: attemptsOf({ mode: 'disabled', outcome: commandFixtures.outcome() }),
      input: inputOf(Buffer.from('input')),
      preparer: preparerOf(commandFixtures.prepared()),
      result: resultOf(),
    });
    const result = await executor.execute(
      { ...ctx, runtime: overridden },
      { command: 'cmd' },
      {},
    );
    expect(result).toBe(defaultResult);
  });
});
