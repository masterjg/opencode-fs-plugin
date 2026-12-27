import { JobHandler } from '@/tools/job/job-handler.js';
import type { JobInput } from '@/tools/job/job-input.js';
import { JobSchema } from '@/tools/job/job-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Background job control tool specification. */
export class JobTool implements ToolSpec<JobInput> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: ToolSpec<JobInput>['pipeable'];

  public readonly schema: TSchema;

  private readonly handler: JobHandler = new JobHandler();

  public constructor() {
    this.description = 'Inspect, wait for, cancel, or list background fs jobs. '
      + 'Jobs are created by passing background: true to any fs tool. '
      + 'wait returns the original tool result when the job completes; a timeout returns the current status.';
    this.mutates = true;
    this.name = 'job';
    this.pipeable = false;
    this.schema = new JobSchema().schema;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<JobInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
