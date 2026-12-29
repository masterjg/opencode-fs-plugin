import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { AttemptSequence } from '@/tools/command/attempt-sequence.js';
import type { CagedInput } from '@/tools/command/caged-input.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import type { CommandResult } from '@/tools/command/command-result.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { ExecuteCommand } from '@/tools/command/execute-command.js';
import type { NetworkAttempt } from '@/tools/command/network-attempt.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PreparedCagedCommand } from '@/tools/command/prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const decidePath = async (): Promise<boolean> => await Promise.resolve(true);

const result: CommandResult = {
  metadata: { ok: true },
  stdout: Buffer.from(''),
};

/** Builds a minimal attempt sequence capturing the caged base input. */
const attemptsOf = function attemptsOf(
  onBase: (base: Ro<Omit<CagedInput, 'network'>>) => void,
): AttemptSequence {
  return {
    run: async (ctx: Ro<object>, base: Ro<Omit<CagedInput, 'network'>>): Promise<NetworkAttempt> => {
      await Promise.resolve();
      expect(ctx).toBeDefined();
      onBase(base);
      return { mode: 'proxy', outcome: commandFixtures.outcome() };
    },
  };
};

/** Builds an executor around a prepared command. */
const executorFor = function executorFor(
  prepared: PreparedCagedCommand,
  onBase: (base: Ro<Omit<CagedInput, 'network'>>) => void,
): ExecuteCommand {
  return new ExecuteCommand({
    attempts: attemptsOf(onBase),
    input: { resolve: async (): Promise<undefined> => await Promise.resolve(NO_VALUE) },
    preparer: { prepare: async (): Promise<PreparedCagedCommand> => await Promise.resolve(prepared) },
    result: { build: (): CommandResult => result },
  });
};

it('forwards a prepared path decider into caged input', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    const prepared: PreparedCagedCommand = commandFixtures.prepared({
      pathDecider: decidePath,
      tempDir: path.join(root, 'temp'),
    });
    let seen: Ro<Omit<CagedInput, 'network'>> | undefined;
    await executorFor(prepared, (base): void => {
      seen = base;
    }).execute(
      ctx,
      { command: 'cmd' },
      {},
    );
    expect(seen?.pathDecider).toBe(decidePath);
  });
});
