import type { Input as JobInput } from '@/tools/system/job/input.js';

import { ToolRunner as JobToolRunner } from '@/tools/system/job/tool-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Handles background job control tool execution. */
export class Handler implements ToolHandler<JobInput> {
  private readonly runner: JobToolRunner = new JobToolRunner();

  public async execute(ctx: Ro<RunContext>, input: Ro<JobInput>): Promise<ToolResult> {
    return await this.runner.run(ctx, input);
  }
}
