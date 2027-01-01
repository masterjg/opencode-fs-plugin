import type { Approver as AttemptApprover } from '@/tools/system/command/attempt/approver.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const INITIAL_APPROVAL_ROUND = 1;

/**
 * Runs the initial caged attempt and hands it to the approval follow-up rounds.
 */
export class Attempts implements AttemptSequence {
  private readonly approver: Ro<AttemptApprover>;

  private readonly executor: Ro<AttemptExecutor>;

  /**
   * Creates the attempts instance.
   *
   * @param executor The executor input.
   * @param approver The approver input.
   */
  public constructor(executor: Ro<AttemptExecutor>, approver: Ro<AttemptApprover>) {
    this.executor = executor;
    this.approver = approver;
  }

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param network The network input.
   * @returns The resulting value.
   */
  public async run(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
  ): Promise<NetworkAttempt> {
    const attempt: NetworkAttempt = await this.executor.execute(
      ctx,
      base,
      network.assert.bind(network),
    );
    return await this.approver.approve(
      ctx,
      base,
      network,
      attempt,
      INITIAL_APPROVAL_ROUND,
    );
  }
}
