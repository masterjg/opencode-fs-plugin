import { expect, it } from 'vitest';
import type { Approver as AttemptApprover } from '@/tools/system/command/attempt/approver.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import { Attempts as RunAttempts } from '@/tools/system/command/run/attempts.js';

const APPROVER_ARGUMENT_COUNT = 5;

const EXECUTOR_ARGUMENT_COUNT = 3;

const base: CagedInput = commandFixtures.cagedInput();

/**
 * Handles the attempt of operation.
 *
 * @returns The resulting value.
 */
const attemptOf = (): NetworkAttempt => ({
  mode: 'disabled',
  outcome: commandFixtures.outcome(),
});

it('runs the initial attempt and hands it to the round approver', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const final = attemptOf();
    const calls: string[] = [];
    const executor: AttemptExecutor = {
      /**
       * Executes the configured value.
       *
       * @param args The args input.
       * @returns The resulting value.
       */
      execute: async (...args: readonly unknown[]): Promise<NetworkAttempt> => {
        await Promise.resolve();
        expect(args).toHaveLength(EXECUTOR_ARGUMENT_COUNT);
        calls.push('execute');
        return attemptOf();
      },
    };
    const approver: AttemptApprover = {
      /**
       * Handles the approve operation.
       *
       * @param args The args input.
       * @returns The resulting value.
       */
      approve: async (...args: readonly unknown[]): Promise<NetworkAttempt> => {
        await Promise.resolve();
        expect(args).toHaveLength(APPROVER_ARGUMENT_COUNT);
        calls.push('approve');
        return final;
      },
    };
    const network = commandFixtures.approvals();
    const result = await new RunAttempts(executor, approver).run(
      ctx,
      base,
      network,
    );
    expect(result).toBe(final);
    expect(calls).toEqual(['execute', 'approve']);
  });
});
