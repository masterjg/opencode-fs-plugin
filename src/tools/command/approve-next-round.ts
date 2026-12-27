import type { ApprovedPath } from './approved-path.js';
import type { AttemptApprover } from './attempt-approver.js';
import type { AttemptExecutor } from './attempt-executor.js';
import type { CagedInput } from './caged-input.js';
import type { DeniedPathApprover } from './denied-path-approver.js';
import type { NetworkApprovals } from './network-approvals.js';
import type { NetworkAttempt } from './network-attempt.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TWELVE } from '@/core/support/numbers/twelve.js';
import type { UnapprovedPathFinder } from './unapproved-path-finder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface RoundRequest {
  readonly base: Ro<Omit<CagedInput, 'network'>>;
  readonly ctx: Ro<RunContext>;
}

/** Re-runs denied commands after requesting external-directory approvals. */
export class ApproveNextRound implements AttemptApprover {
  private readonly approver: Ro<DeniedPathApprover>;

  private readonly executor: Ro<AttemptExecutor>;

  private readonly unapproved: Ro<UnapprovedPathFinder>;

  public constructor(
    approver: Ro<DeniedPathApprover>,
    executor: Ro<AttemptExecutor>,
    unapproved: Ro<UnapprovedPathFinder>,
  ) {
    this.approver = approver;
    this.executor = executor;
    this.unapproved = unapproved;
  }

  public async approve(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
    attempt: Ro<NetworkAttempt>,
    round: number,
  ): Promise<NetworkAttempt> {
    const deniedPaths: string[] = this.unapproved.find(
      ctx,
      network,
      attempt.outcome,
    );
    const added: ApprovedPath[] = await this.approver.approve(
      ctx,
      network,
      deniedPaths,
    );
    network.approve(added);
    return await this.nextRound(
      { base, ctx },
      {
        added,
        attempt,
        network,
        round,
      },
    );
  }

  private async nextRound(
    request: Ro<RoundRequest>,
    state: Ro<{
      readonly added: readonly ApprovedPath[];
      readonly attempt: Ro<NetworkAttempt>;
      readonly network: Ro<NetworkApprovals>;
      readonly round: number;
    }>,
  ): Promise<NetworkAttempt> {
    if (state.added.length === ZERO || state.round === TWELVE) {
      return state.attempt;
    }
    const nextAttempt: NetworkAttempt = await this.executor.execute(
      request.ctx,
      request.base,
      state.network.assert,
    );
    return await this.approve(
      request.ctx,
      request.base,
      state.network,
      nextAttempt,
      state.round + ONE,
    );
  }
}
