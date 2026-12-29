import type { Approver as AttemptApprover } from '../attempt/approver.js';
import type { Executor as AttemptExecutor } from '../attempt/executor.js';
import type { Sequence as AttemptSequence } from '../attempt/sequence.js';
import type { Input as CagedInput } from '../caged/input.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Approvals as NetworkApprovals } from '../network/approvals.js';
import type { Attempt as NetworkAttempt } from '../network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs the initial caged attempt and hands it to the approval follow-up rounds. */
export class Attempts implements AttemptSequence {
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
      Digits.one,
    );
  }
}
