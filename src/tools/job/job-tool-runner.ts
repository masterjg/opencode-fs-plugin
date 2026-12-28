import { JobCommandDispatcher } from '@/tools/job/job-command-dispatcher.js';
import type { JobDispatcher } from '@/tools/job/job-dispatcher.js';
import type { JobExecutionGuard } from '@/tools/job/job-execution-guard.js';
import { JobFaultGuard } from '@/tools/job/job-fault-guard.js';
import type { JobInput } from '@/tools/job/job-input.js';
import type { JobRunner } from '@/tools/job/job-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SessionOwner } from '@/tools/job/session-owner.js';
import type { SessionOwnerResolving } from '@/tools/job/session-owner-resolving.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Runs job control requests with owner resolution and failure mapping. */
export class JobToolRunner implements JobRunner {
  private readonly dispatcher: JobDispatcher = new JobCommandDispatcher();

  private readonly guard: JobExecutionGuard = new JobFaultGuard();

  private readonly owners: SessionOwnerResolving = new SessionOwner();

  public async run(ctx: Ro<RunContext>, input: Ro<JobInput>): Promise<ToolResult> {
    return await this.guard.guard(async (): Promise<ToolResult> => {
      const owner: string = this.owners.resolve(ctx);
      return await this.dispatcher.dispatch(
        ctx.jobs,
        input,
        owner,
      );
    });
  }
}
