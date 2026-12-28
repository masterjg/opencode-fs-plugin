import type { JobInput } from '@/tools/job/job-input.js';
import type { JobRunner } from '@/tools/job/job-runner.js';
import { JobToolRunner } from '@/tools/job/job-tool-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handles background job control tool execution. */
export class JobHandler implements ToolHandler<JobInput> {
  private readonly runner: JobRunner = new JobToolRunner();

  public async execute(ctx: Ro<RunContext>, input: Ro<JobInput>): Promise<ToolResult> {
    return await this.runner.run(ctx, input);
  }
}
