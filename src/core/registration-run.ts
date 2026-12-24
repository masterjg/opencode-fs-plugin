import type { JobManager, JobStatus } from './jobs.js';
import { jsonResult } from './job-tool-results.js';
import { mk } from './marker.js';
import type { RenderedResult } from './format.js';
import type { Ro } from './readonly.js';
import { sessionOwner } from './job-tool-run.js';
export type BackgroundSpecRequest = { readonly context: { readonly sessionID: string }; readonly jobs: JobManager }
  & { readonly run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>; readonly tool: string };
const jobHandleResult = (job: JobStatus): RenderedResult => jsonResult(
  { ...{ jobId: job.id, state: job.state }, ...{ statusPath: job.statusPath, tool: job.tool } },
  { ...{ background: true, jobId: job.id }, ...{ ok: true, statusPath: job.statusPath } },
);
export const isBackgroundRequest = (
  value: unknown,
): value is { readonly background?: unknown } => typeof value === 'object'
  && value !== null
  && mk('background' in value, /m69/u);
export const runBackgroundSpec = async (
  request: Extract<Exclude<Extract<Ro<BackgroundSpecRequest>, unknown>, never>, unknown>,
): Promise<RenderedResult> => {
  const { jobs, tool } = request;
  const { run, context } = request;
  const owner: string = sessionOwner(context);
  const job: JobStatus = await jobs.start(
    tool,
    run,
    owner,
  );
  return jobHandleResult(job);
};
