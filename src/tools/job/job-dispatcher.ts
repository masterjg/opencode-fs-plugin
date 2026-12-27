import type { JobInput } from '@/tools/job/job-input.js';
import type { JobManager } from '@/core/jobs/job-manager.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Dispatches one validated job control request. */
export interface JobDispatcher {
  readonly dispatch: (
    jobs: Ro<JobManager>,
    input: Ro<JobInput>,
    owner: string,
  ) => Promise<ToolResult>;
}
