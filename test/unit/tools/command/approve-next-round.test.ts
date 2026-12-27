import { expect, it } from 'vitest';
import type { ApprovedPath } from '@/tools/command/approved-path.js';
import { ApproveNextRound } from '@/tools/command/approve-next-round.js';
import type { AttemptExecutor } from '@/tools/command/attempt-executor.js';
import type { CagedInput } from '@/tools/command/caged-input.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import type { DeniedPathApprover } from '@/tools/command/denied-path-approver.js';
import type { NetworkApprovals } from '@/tools/command/network-approvals.js';
import type { NetworkAttempt } from '@/tools/command/network-attempt.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TWELVE } from '@/core/support/numbers/twelve.js';
import { TWO } from '@/core/support/numbers/two.js';
import type { UnapprovedPathFinder } from '@/tools/command/unapproved-path-finder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const base: CagedInput = commandFixtures.cagedInput();

const attemptOf = (outcome: Ro<ReturnType<typeof commandFixtures.outcome>>): NetworkAttempt => ({
  mode: 'disabled',
  outcome,
});

const deniedApprover: DeniedPathApprover = {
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

const simpleExecutor = (attempt: NetworkAttempt): AttemptExecutor => ({
  execute: async (): Promise<NetworkAttempt> => {
    await Promise.resolve();
    return attempt;
  },
});

it('approves denied paths and reruns until no new approvals are found', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const first = attemptOf(commandFixtures.outcome());
    const second = attemptOf(commandFixtures.outcome());
    let roundCalls = ZERO;
    const finder: UnapprovedPathFinder = {
      find: (): string[] => {
        roundCalls += ONE;
        return roundCalls === ONE ? ['/denied'] : [];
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
      ONE,
    );
    expect(result).toBe(second);
    expect(roundCalls).toBe(TWO);
    expect(network.approved).toEqual([{ full: '/denied' }]);
  });
});

it('stops after twelve approval rounds even when paths were added', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const attempt = attemptOf(commandFixtures.outcome());
    const finder: UnapprovedPathFinder = {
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
      TWELVE,
    );
    expect(result).toBe(attempt);
    expect(network.approved).toEqual([{ full: '/denied' }]);
  });
});
