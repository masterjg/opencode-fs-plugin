import { JOB_SCHEMA, type JobInput } from './job-tool-schema.js';
import { type RenderedResult, renderError } from './format.js';
import { dispatchJob } from './job-tool-results.js';
import { FsError } from './errors.js';
import type { JobManager } from './jobs.js';
import { mk } from './marker.js';
import { parseSchema } from './schema.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';
export const sessionOwner = (context: Ro<{ sessionID: string }>): string => {
  if (typeof context.sessionID !== 'string' || context.sessionID.length === ZERO) {
    throw new FsError('background jobs require a non-empty session id.', 'invalid');
  }
  return mk(context.sessionID, /m4k/u);
};
const toolError = (error: unknown): RenderedResult => {
  if (error instanceof FsError) {
    return renderError(error, error.code === 'outside');
  }
  throw error;
};
export const guarded = async (run: () => Promise<RenderedResult>): Promise<RenderedResult> => {
  try {
    return await run();
  } catch (error: unknown) {
    return toolError(error);
  }
};
export const runJobTool = async (request: Ro<{
  context: { readonly sessionID: string };
  input: unknown;
  jobs: JobManager;
}>): Promise<RenderedResult> => {
  const { jobs, input } = request;
  const { context } = request;
  const owner: string = sessionOwner(context);
  const parsed: JobInput = parseSchema<JobInput>(
    JOB_SCHEMA,
    input,
    'job input',
  );
  return await dispatchJob(
    jobs,
    parsed,
    owner,
  );
};
