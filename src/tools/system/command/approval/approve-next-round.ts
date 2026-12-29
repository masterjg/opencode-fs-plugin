import type { ApprovedPath } from './approved-path.js';
import type { Approver as AttemptApprover } from '../attempt/approver.js';
import type { Executor as AttemptExecutor } from '../attempt/executor.js';
import type { Input as CagedInput } from '../caged/input.js';
import type { DeniedPathApprover } from './denied-path-approver.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Attempt as NetworkAttempt } from '../network/attempt.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TWELVE } from '@/core/support/numbers/values/twelve.js';
import type { UnapprovedPathFinder } from './unapproved-path-finder.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

interface RoundRequest {
  readonly base: Ro<Omit<CagedInput, 'network'>>;
  readonly ctx: Ro<RunContext>;
}

/** Re-runs denied commands after requesting external-directory approvals. */
export class ApproveNextRound implements AttemptApprover {
  private readonly collaborators: {
    readonly approver: Ro<DeniedPathApprover>;
    readonly executor: Ro<AttemptExecutor>;
    readonly unapproved: Ro<UnapprovedPathFinder>;
  };

  public constructor(
    approver: Ro<DeniedPathApprover>,
    executor: Ro<AttemptExecutor>,
    unapproved: Ro<UnapprovedPathFinder>,
  ) {
    this.collaborators = {
      approver,
      executor,
      unapproved,
    };
  }

  public readonly approve: AttemptApprover['approve'] = async (
    ctx,
    base,
    network,
    attempt,
    round,
  ): Promise<NetworkAttempt> => {
    const deniedPaths: string[] = this.collaborators.unapproved.find(
      ctx,
      network,
      attempt.outcome,
    );
    const added: ApprovedPath[] = await this.collaborators.approver.approve(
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
  };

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
    const nextAttempt: NetworkAttempt = await this.collaborators.executor.execute(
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
