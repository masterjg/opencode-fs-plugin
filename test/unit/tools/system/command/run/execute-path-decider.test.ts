import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { ExecuteCommand } from '@/tools/system/command/execution/execute-command.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Handles the decide path operation.
 *
 * @returns The resulting value.
 */
const decidePath = async (): Promise<boolean> => await Promise.resolve(true);

const result: CommandResult = {
  metadata: { ok: true },
  stdout: Buffer.from(''),
};

/**
 * Builds a minimal attempt sequence capturing the caged base input.
 *
 * @param onBase The on base input.
 * @returns The resulting value.
 */
const attemptsOf = function attemptsOf(
  onBase: (base: Ro<Omit<CagedInput, 'network'>>) => void,
): AttemptSequence {
  return {
    /**
     * Runs the configured value.
     *
     * @param ctx The ctx input.
     * @param base The base input.
     * @returns The resulting value.
     */
    run: async (ctx: Ro<object>, base: Ro<Omit<CagedInput, 'network'>>): Promise<NetworkAttempt> => {
      await Promise.resolve();
      expect(ctx).toBeDefined();
      onBase(base);
      return { mode: 'proxy', outcome: commandFixtures.outcome() };
    },
  };
};

/**
 * Builds an executor around a prepared command.
 *
 * @param prepared The prepared input.
 * @param onBase The on base input.
 * @returns The resulting value.
 */
const executorFor = function executorFor(
  prepared: PreparedCagedCommand,
  onBase: (base: Ro<Omit<CagedInput, 'network'>>) => void,
): ExecuteCommand {
  return new ExecuteCommand({
    attempts: attemptsOf(onBase),
    input: {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      resolve: async (): Promise<undefined> => await Promise.resolve(NO_VALUE),
    },
    preparer: {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      prepare: async (): Promise<PreparedCagedCommand> => await Promise.resolve(prepared),
    },
    result: {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      build: (): CommandResult => result,
    },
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
