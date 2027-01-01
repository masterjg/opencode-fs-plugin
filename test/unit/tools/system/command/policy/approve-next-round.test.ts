import { expect, it } from 'vitest';
import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import { ApproveNextRound } from '@/tools/system/command/approval/approve-next-round.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import type { DeniedPathApprover } from '@/tools/system/command/approval/denied-path-approver.js';
import { gates } from '@support/tools/system/command/gates.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { UnapprovedPathFinder } from '@/tools/system/command/approval/unapproved-path-finder.js';

const FIRST_ROUND_CALL_COUNT = 1;

const FIRST_ROUND_LIMIT = 1;

const INITIAL_ROUND_CALL_COUNT = 0;

const MAX_APPROVAL_ROUNDS = 12;

const ROUND_CALL_INCREMENT = 1;

const SECOND_ROUND_CALL_COUNT = 2;

const base: CagedInput = commandFixtures.cagedInput();

/**
 * Handles the attempt of operation.
 *
 * @param outcome The outcome input.
 * @returns The resulting value.
 */
const attemptOf = (outcome: Ro<ReturnType<typeof commandFixtures.outcome>>): NetworkAttempt => ({
  mode: 'disabled',
  outcome,
});

const deniedApprover: DeniedPathApprover = {
  /**
   * Handles the approve operation.
   *
   * @param ctx The ctx input.
   * @param network The network input.
   * @param deniedPaths The denied paths input.
   * @returns The resulting value.
   */
  approve: async (
    ctx: Ro<RunContext>,
    network: Ro<NetworkApprovals>,
    deniedPaths: readonly string[],
  ): Promise<ApprovedPath[]> => {
    await Promise.resolve();
    expect(ctx).toBeDefined();
    expect(network).toBeDefined();
    return deniedPaths.map((full: string): ApprovedPath => ({ full }));
  },
};

/**
 * Handles the simple executor operation.
 *
 * @param attempt The attempt input.
 * @returns The resulting value.
 */
const simpleExecutor = (attempt: NetworkAttempt): AttemptExecutor => ({
  /**
   * Executes the configured value.
   *
   * @returns The resulting value.
   */
  execute: async (): Promise<NetworkAttempt> => {
    await Promise.resolve();
    return attempt;
  },
});

it('approves denied paths and reruns until no new approvals are found', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const first = attemptOf(commandFixtures.outcome());
    const second = attemptOf(commandFixtures.outcome());
    let roundCalls = INITIAL_ROUND_CALL_COUNT;
    const finder: UnapprovedPathFinder = {
      /**
       * Finds the configured value.
       *
       * @returns The resulting value.
       */
      find: (): string[] => {
        roundCalls += ROUND_CALL_INCREMENT;
        return roundCalls === FIRST_ROUND_CALL_COUNT ? ['/denied'] : [];
      },
    };
    const executor = simpleExecutor(second);
    const network = commandFixtures.approvals();
    const round = new ApproveNextRound(
      deniedApprover,
      executor,
      finder,
    );
    const result = await round.approve(
      ctx,
      base,
      network,
      first,
      FIRST_ROUND_LIMIT,
    );
    expect(result).toBe(second);
    expect(roundCalls).toBe(SECOND_ROUND_CALL_COUNT);
    expect(network.approved).toEqual([{ full: '/denied' }]);
  });
});

it('grants approved paths to the retry input', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const captured = gates.capturingExecutor(attemptOf(commandFixtures.outcome()));
    const first = attemptOf(commandFixtures.outcome());
    const round = new ApproveNextRound(
      deniedApprover,
      captured.executor,
      gates.deniedOnceFinder(),
    );
    await round.approve(
      ctx,
      {
        ...base,
        allowed: [{ full: '/denied' }],
      },
      commandFixtures.approvals(),
      first,
      FIRST_ROUND_LIMIT,
    );
    expect(captured.bases[SequenceIndexes.first]?.allowed).toEqual([{ full: '/denied' }]);
  });
});

it('returns the attempt without rerunning when the signal is aborted', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const first = attemptOf(commandFixtures.outcome());
    const executor = simpleExecutor(attemptOf(commandFixtures.outcome()));
    const round = new ApproveNextRound(
      deniedApprover,
      executor,
      gates.deniedOnceFinder(),
    );
    const result = await round.approve(
      ctx,
      base,
      commandFixtures.approvals(),
      first,
      FIRST_ROUND_LIMIT,
    );
    expect(result).toBe(first);
  }, { signal: controller.signal });
});

it('stops after twelve approval rounds even when paths were added', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const attempt = attemptOf(commandFixtures.outcome());
    const finder: UnapprovedPathFinder = {
      /**
       * Finds the configured value.
       *
       * @returns The resulting value.
       */
      find: (): string[] => ['/denied'],
    };
    const network = commandFixtures.approvals();
    const round = new ApproveNextRound(
      deniedApprover,
      simpleExecutor(attempt),
      finder,
    );
    const result = await round.approve(
      ctx,
      base,
      network,
      attempt,
      MAX_APPROVAL_ROUNDS,
    );
    expect(result).toBe(attempt);
    expect(network.approved).toEqual([{ full: '/denied' }]);
  });
});
