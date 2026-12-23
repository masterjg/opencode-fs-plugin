import type {
  JobManager,
  JobStatus,
  JobWait,
} from './core/jobs.js';
import { mutableSchema, parseSchema } from './core/schema.js';
import {
  NUMBER_600000,
  ONE,
  TWO,
  ZERO,
} from './core/numbers.js';
import { type RenderedResult, renderError } from './core/format.js';
import type { DeepReadonly } from './core/readonly.js';
import { FsError } from './core/errors.js';
import { timeoutMsField } from './core/schema-fields.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import type { TSchema } from '@sinclair/typebox';
import { typebox } from './core/typebox.js';

/** Marks one schema field optional. @param schema - @returns */
const optionalField = (schema: DeepReadonly<TSchema>): TSchema => typebox.optional(mutableSchema(schema));
const JOB_SCHEMA: TSchema = typebox.object(
  {
    cancel: optionalField(typebox.boolean({ description: 'Abort a running job.' })),
    id: optionalField(typebox.string({ description: 'Background job id.' })),
    list: optionalField(typebox.boolean({ description: 'List all jobs, newest first.' })),
    timeoutMs: timeoutMsField('Maximum wait in milliseconds. Default 600000.', ONE),
    wait: optionalField(typebox.boolean({ description: 'Wait for the job to finish.' })),
  },
  { additionalProperties: false },
);

/** Background jobs are session-scoped. The host must supply a non-empty session id; never fall back to the direct-call test owner in production. @param context - @returns */
export const sessionOwner = (context: DeepReadonly<{ sessionID: string }>): string => {
  if (typeof context.sessionID !== 'string' || context.sessionID.length === ZERO) {
    throw new FsError('background jobs require a non-empty session id.', 'invalid');
  }
  return context.sessionID;
};

/** Parsed `fs.job` input. */
interface JobInput {
  readonly cancel?: boolean;
  readonly id?: string;
  readonly list?: boolean;
  readonly timeoutMs?: number;
  readonly wait?: boolean;
}

/** Renders one JSON content body with its metadata. @param value - @param metadata - @returns */
export const jsonResult = (value: object, metadata: DeepReadonly<Record<string, unknown>>): RenderedResult => ({
  content: JSON.stringify(
    value,
    null,
    TWO,
  ),
  metadata,
});

/** Renders one job status, with optional extra fields in content and metadata. @param status - @param ok - @param extra - @returns */
const statusResult = (
  status: JobStatus,
  ok: boolean,
  extra: DeepReadonly<Record<string, unknown>> = {},
): RenderedResult =>
  jsonResult(
    { ...status, ...extra },
    {
      jobId: status.id,
      ok,
      state: status.state,
      ...extra,
    },
  );

/** Maps a domain failure to its rendered error; other errors propagate. @param error - @returns */
const toolError = (error: unknown): RenderedResult => {
  if (error instanceof FsError) {
    return renderError(error, error.code === 'outside');
  }
  throw error;
};

/** Runs one execute body, rendering a domain failure instead of throwing. @param run - the execute body. @returns the rendered result. */
export const guarded = async (run: () => Promise<RenderedResult>): Promise<RenderedResult> => {
  try {
    return await run();
  } catch (error: unknown) {
    return toolError(error);
  }
};

/** Lists jobs, rejecting a list request combined with id, wait, or cancel. @param jobs - @param parsed - @param owner - @returns */
const jobListResult = (jobs: DeepReadonly<JobManager>, parsed: JobInput, owner: string): RenderedResult => {
  if (typeof parsed.id !== 'undefined' || (parsed.wait ?? false) || (parsed.cancel ?? false)) {
    throw new FsError('list cannot be combined with id, wait, or cancel.', 'invalid');
  }
  return jsonResult({ jobs: jobs.list(owner) }, { ok: true });
};

/** One wait request for a session-scoped job. */
interface JobWaitRequest {
  readonly id: string;
  readonly jobs: JobManager;
  readonly owner: string;
  readonly timeoutMs: number | undefined;
}

/** Waits for one job and renders its result or current status. @returns */
const jobWaitResult = async ({
  jobs,
  id,
  timeoutMs = NUMBER_600000,
  owner,
}: DeepReadonly<JobWaitRequest>): Promise<RenderedResult> => {
  const waited: JobWait = await jobs.wait(
    id,
    timeoutMs,
    owner,
  );
  const result: RenderedResult | undefined = waited.result;
  if (typeof result !== 'undefined') {
    return {
      content: result.content,
      metadata: {
        ...result.metadata,
        jobId: waited.status.id,
        state: waited.status.state,
        timedOut: waited.timedOut,
      },
    };
  }
  return statusResult(
    waited.status,
    false,
    { timedOut: waited.timedOut },
  );
};

/** Dispatches one parsed `fs.job` request. @returns */
const jobIdOf = (parsed: DeepReadonly<JobInput>): string => {
  const jobId: string | undefined = parsed.id;
  if (typeof jobId === 'undefined' || jobId.length === ZERO) {
    throw new FsError('job requires id or list.', 'invalid');
  }
  return jobId;
};

const cancelResult = (
  jobs: DeepReadonly<JobManager>,
  parsed: DeepReadonly<JobInput>,
  jobId: string,
  owner: string,
): RenderedResult => {
  if (parsed.wait ?? false) {
    throw new FsError('cancel and wait are mutually exclusive.', 'invalid');
  }
  return statusResult(jobs.cancel(jobId, owner), true);
};
const waitOrStatusResult = async (
  jobs: DeepReadonly<JobManager>,
  parsed: DeepReadonly<JobInput>,
  jobId: string,
  owner: string,
): Promise<RenderedResult> => {
  if (parsed.wait ?? false) {
    return await jobWaitResult({
      id: jobId,
      jobs,
      owner,
      timeoutMs: parsed.timeoutMs,
    });
  }
  return statusResult(jobs.status(jobId, owner), true);
};
const runJobTool = async ({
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
  if (parsed.list ?? false) {
    return jobListResult(
      jobs,
      parsed,
      owner,
    );
  }
  const jobId: string = jobIdOf(parsed);
  if (parsed.cancel ?? false) {
    return cancelResult(
      jobs,
      parsed,
      jobId,
      owner,
    );
  }
  return await waitOrStatusResult(
    jobs,
    parsed,
    jobId,
    owner,
  );
};

/** Registers the `fs.job` tool. @param editor - @param jobs - */
export const registerJobTool = (editor: DeepReadonly<ToolEditor>, jobs: DeepReadonly<JobManager>): void => {
  editor.add({
    description:
      'Inspect, wait for, cancel, or list background fs jobs. Jobs are created by passing background: true to any fs tool. wait returns the original tool result when the job completes; a timeout returns the current status.',
    execute: async (input: unknown, context: { readonly sessionID: string }): Promise<RenderedResult> =>
      await guarded(
        async (): Promise<RenderedResult> =>
          await runJobTool({
            context,
            input,
            jobs,
          }),
      ),
    input: JOB_SCHEMA,
    name: 'job',
    options: { namespace: 'fs', permission: 'fs_job' },
  });
};
