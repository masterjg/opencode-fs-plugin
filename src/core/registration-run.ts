import type {
  JobManager,
  JobStatus,
} from './jobs.js';
import type { DeepReadonly } from './readonly.js';
import { jsonResult } from './job-tool-results.js';
import type { RenderedResult } from './format.js';
import { sessionOwner } from './job-tool-run.js';

/** One background tool execution request. */
export interface BackgroundSpecRequest {
  readonly context: { readonly sessionID: string };
  readonly jobs: JobManager;
  readonly run: (signal: DeepReadonly<AbortSignal>) => Promise<RenderedResult>;
  readonly tool: string;
}

/**
 * Renders the handle for a newly started background job.
 * @param job - Started job status.
 * @returns The rendered job handle.
 */
const jobHandleResult = (job: JobStatus): RenderedResult => jsonResult(
  {
    jobId: job.id,
    state: job.state,
    statusPath: job.statusPath,
    tool: job.tool,
  },
  {
    background: true,
    jobId: job.id,
    ok: true,
    statusPath: job.statusPath,
  },
);

/**
 * Determines whether a parsed tool input requests background execution.
 * @param value - Parsed tool input.
 * @returns True when the input carries a background property.
 */
export const isBackgroundRequest = (
  value: unknown,
): value is { readonly background?: unknown } => typeof value === 'object'
  && value !== null
  && 'background' in value;

/**
 * Runs one tool call as a background job and renders its handle.
 * @param request - Job manager, job body, tool name, and context.
 * @returns The rendered job handle.
 */
export const runBackgroundSpec = async ({
  jobs,
  tool,
  run,
  context,
}: DeepReadonly<BackgroundSpecRequest>): Promise<RenderedResult> => {
  const owner: string = sessionOwner(context);
  const job: JobStatus = await jobs.start(
    tool,
    run,
    owner,
  );
  return jobHandleResult(job);
};
