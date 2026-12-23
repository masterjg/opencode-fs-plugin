import { JOB_SCHEMA, type JobInput } from './job-tool-schema.js';
import { type RenderedResult, renderError } from './format.js';
import type { DeepReadonly } from './readonly.js';
import { dispatchJob } from './job-tool-results.js';
import { FsError } from './errors.js';
import type { JobManager } from './jobs.js';
import { parseSchema } from './schema.js';
import { ZERO } from './numbers.js';

/**
 * Requires a non-empty session owner for background jobs.
 * Background jobs are session-scoped. The host must supply a non-empty session
 * id; never fall back to the direct-call test owner in production.
 * @param context - Session context.
 * @returns The session id.
 */
export const sessionOwner = (context: DeepReadonly<{ sessionID: string }>): string => {
  if (typeof context.sessionID !== 'string' || context.sessionID.length === ZERO) {
    throw new FsError('background jobs require a non-empty session id.', 'invalid');
  }
  return context.sessionID;
};

/**
 * Maps a domain failure to its rendered error; other errors propagate.
 * @param error - Caught value.
 * @returns The rendered error.
 */
const toolError = (error: unknown): RenderedResult => {
  if (error instanceof FsError) {
    return renderError(error, error.code === 'outside');
  }
  throw error;
};

/**
 * Runs one execute body, rendering a domain failure instead of throwing.
 * @param run - The execute body.
 * @returns The rendered result.
 */
export const guarded = async (run: () => Promise<RenderedResult>): Promise<RenderedResult> => {
  try {
    return await run();
  } catch (error: unknown) {
    return toolError(error);
  }
};

/**
 * Runs one parsed `fs.job` request for the calling session.
 * @param request - Jobs, raw input, and session context.
 * @returns The rendered result.
 */
export const runJobTool = async ({
  jobs,
  input,
  context,
}: DeepReadonly<{
  context: { readonly sessionID: string };
  input: unknown;
  jobs: JobManager;
}>): Promise<RenderedResult> => {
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
