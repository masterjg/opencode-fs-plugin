import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Approver as AttemptApprover } from '@/tools/system/command/attempt/approver.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { DeniedPathApprover } from '@/tools/system/command/approval/denied-path-approver.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { UnapprovedPathFinder } from '@/tools/system/command/approval/unapproved-path-finder.js';

const MAXIMUM_APPROVAL_ROUNDS = 12;

interface RoundRequest {
  readonly base: Ro<Omit<CagedInput, 'network'>>;
  readonly ctx: Ro<RunContext>;
}

/**
 * Re-runs denied commands after requesting external-directory approvals.
 */
export class ApproveNextRound implements AttemptApprover {
  private readonly collaborators: {
    readonly approver: Ro<DeniedPathApprover>;
    readonly executor: Ro<AttemptExecutor>;
    readonly unapproved: Ro<UnapprovedPathFinder>;
  };

  /**
   * Creates the approve next round instance.
   *
   * @param approver The approver input.
   * @param executor The executor input.
   * @param unapproved The unapproved input.
   */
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

  /**
   * Merges approved paths into the retry grants without duplicates.
   *
   * @param current The current grants input.
   * @param added The added grants input.
   * @returns The merged grants.
   */
  private static mergedAllowed(
    current: readonly ApprovedPath[],
    added: readonly ApprovedPath[],
  ): readonly ApprovedPath[] {
    const merged: ApprovedPath[] = [];
    for (const entry of [...current, ...added]) {
      if (!merged.some((existing: ApprovedPath): boolean => existing.full === entry.full)) {
        merged.push({ full: entry.full });
      }
    }
    return merged;
  }

  /**
   * Builds the retry input with newly approved paths merged into its grants.
   *
   * @param base The base input.
   * @param added The added grants input.
   * @returns The retry input.
   */
  private static retryBase(
    base: Ro<Omit<CagedInput, 'network'>>,
    added: readonly ApprovedPath[],
  ): Ro<Omit<CagedInput, 'network'>> {
    return {
      ...base,
      allowed: ApproveNextRound.mergedAllowed(base.allowed, added),
    };
  }

  /**
   * Handles the approve operation.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param network The network input.
   * @param attempt The attempt input.
   * @param round The round input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the next round operation.
   *
   * @param request The request input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private async nextRound(
    request: Ro<RoundRequest>,
    state: Ro<{
      readonly added: readonly ApprovedPath[];
      readonly attempt: Ro<NetworkAttempt>;
      readonly network: Ro<NetworkApprovals>;
      readonly round: number;
    }>,
  ): Promise<NetworkAttempt> {
    if (state.added.length === CollectionSizes.empty || state.round === MAXIMUM_APPROVAL_ROUNDS) {
      return state.attempt;
    }
    if (request.ctx.signal.aborted) {
      return state.attempt;
    }
    const retryBase: Ro<Omit<CagedInput, 'network'>> = ApproveNextRound.retryBase(request.base, state.added);
    const nextAttempt: NetworkAttempt = await this.collaborators.executor.execute(
      request.ctx,
      retryBase,
      state.network.assert.bind(state.network),
    );
    return await this.approve(
      request.ctx,
      retryBase,
      state.network,
      nextAttempt,
      state.round + SequenceIndexes.next,
    );
  }
}
