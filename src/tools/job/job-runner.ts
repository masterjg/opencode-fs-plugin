import type { JobInput } from '@/tools/job/job-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Executes one background job control request in a run context. */
export interface JobRunner {
  readonly run: (ctx: Ro<RunContext>, input: Ro<JobInput>) => Promise<ToolResult>;
}
