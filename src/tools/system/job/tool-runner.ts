import { CommandDispatcher as JobCommandDispatcher } from '@/tools/system/job/command-dispatcher.js';
import { FaultGuard as JobFaultGuard } from '@/tools/system/job/fault-guard.js';
import type { Input as JobInput } from '@/tools/system/job/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SessionOwner } from '@/tools/system/job/session-owner.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Runs job control requests with owner resolution and failure mapping.
 */
export class ToolRunner {
  private readonly dispatcher: JobCommandDispatcher = new JobCommandDispatcher();

  private readonly guard: JobFaultGuard = new JobFaultGuard();

  private readonly owners: SessionOwner = new SessionOwner();

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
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
