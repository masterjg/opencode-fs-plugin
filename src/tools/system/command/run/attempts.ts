import type { AttemptApprover } from '../attempt/approver.js';
import type { AttemptExecutor } from '../attempt/executor.js';
import type { AttemptSequence } from '../attempt/sequence.js';
import type { CagedInput } from '../caged/input.js';
import type { NetworkApprovals } from '../network/approvals.js';
import type { NetworkAttempt } from '../network/attempt.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs the initial caged attempt and hands it to the approval follow-up rounds. */
export class RunAttempts implements AttemptSequence {
  private readonly approver: Ro<AttemptApprover>;

  private readonly executor: Ro<AttemptExecutor>;

  public constructor(executor: Ro<AttemptExecutor>, approver: Ro<AttemptApprover>) {
    this.executor = executor;
    this.approver = approver;
  }

  public async run(
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    network: Ro<NetworkApprovals>,
  ): Promise<NetworkAttempt> {
    const attempt: NetworkAttempt = await this.executor.execute(
      ctx,
      base,
      network.assert,
    );
    return await this.approver.approve(
      ctx,
      base,
      network,
      attempt,
      ONE,
    );
  }
}
