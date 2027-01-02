import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { ExecuteCommand } from '@/tools/system/command/execution/execute-command.js';
import { executeFixtures } from '@support/tools/system/command/execute-fixtures.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';

const DEFAULT_TIMEOUT_MS = 120_000;

const EXPLICIT_TIMEOUT_MS = 500;

it('prepares, executes, and cleans up a command call', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const tempDir: string = path.join(root, 'temp');
    await ctx.runtime.fs.mkdir(tempDir);
    const prepared = executeFixtures.preparedAt(tempDir);
    const executor = new ExecuteCommand({
      attempts: executeFixtures.attemptsOf(executeFixtures.proxyAttempt()),
      input: executeFixtures.inputOf(Buffer.from('stdin')),
      preparer: executeFixtures.preparerOf(prepared),
      result: executeFixtures.resultOf(),
    });
    const result = await executor.execute(
      ctx,
      { command: 'cmd' },
      {},
    );
    expect(result).toBe(executeFixtures.defaultResult);
    await expect(ctx.runtime.fs.stat(tempDir)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

it('forwards base, network, and report data to collaborators', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const prepared = executeFixtures.preparedAt(path.join(root, 'temp'));
    let seenBase: Ro<Omit<CagedInput, 'network'>> | undefined;
    let seenReport: Ro<CommandReport> | undefined;
    const executor = new ExecuteCommand({
      attempts: executeFixtures.attemptsOf(executeFixtures.proxyAttempt(), (innerCtx, base, network): void => {
        expect(innerCtx.signal).toBe(ctx.signal);
        expect(innerCtx.pendingAsks).toBeDefined();
        expect(network).toBe(prepared.network);
        seenBase = base;
      }),
      input: executeFixtures.inputOf(Buffer.from('stdin')),
      preparer: executeFixtures.preparerOf(prepared),
      result: executeFixtures.resultOf((report): void => {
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
    const prepared = executeFixtures.preparedAt(tempDir);
    let seenBase: Ro<Omit<CagedInput, 'network'>> | undefined;
    const executor = new ExecuteCommand({
      attempts: executeFixtures.attemptsOf(
        { mode: 'disabled', outcome: commandFixtures.outcome() },
        (innerCtx, base): void => {
          expect(innerCtx.signal.aborted).toBe(false);
          seenBase = base;
        },
      ),
      input: executeFixtures.inputOf(NO_VALUE),
      preparer: executeFixtures.preparerOf(prepared),
      result: executeFixtures.resultOf(),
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
      /**
       * Handles the rm operation.
       */
      rm: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('rm failed');
      },
    });
    const executor = new ExecuteCommand({
      attempts: executeFixtures.attemptsOf({
        mode: 'disabled',
        outcome: commandFixtures.outcome(),
      }),
      input: executeFixtures.inputOf(Buffer.from('input')),
      preparer: executeFixtures.preparerOf(commandFixtures.prepared()),
      result: executeFixtures.resultOf(),
    });
    const result = await executor.execute(
      { ...ctx, runtime: overridden },
      { command: 'cmd' },
      {},
    );
    expect(result).toBe(executeFixtures.defaultResult);
  });
});
