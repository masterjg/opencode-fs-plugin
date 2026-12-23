import type { DeepReadonly } from './readonly.js';
import type { JobManager } from './jobs.js';
import { mutableSchema } from './schema.js';
import { ONE } from './numbers.js';
import { timeoutMsField } from './schema-fields.js';
import type { TSchema } from '@sinclair/typebox';
import { typebox } from './typebox.js';

/**
 * Marks one schema field optional.
 * @param schema - Field schema.
 * @returns The optional schema.
 */
const optionalField = (schema: DeepReadonly<TSchema>): TSchema => typebox.optional(mutableSchema(schema));

export const JOB_SCHEMA: TSchema = typebox.object(
  {
    cancel: optionalField(typebox.boolean({ description: 'Abort a running job.' })),
    id: optionalField(typebox.string({ description: 'Background job id.' })),
    list: optionalField(typebox.boolean({ description: 'List all jobs, newest first.' })),
    timeoutMs: timeoutMsField('Maximum wait in milliseconds. Default 600000.', ONE),
    wait: optionalField(typebox.boolean({ description: 'Wait for the job to finish.' })),
  },
  { additionalProperties: false },
);

/** Parsed `fs.job` input. */
export interface JobInput {
  readonly cancel?: boolean;
  readonly id?: string;
  readonly list?: boolean;
  readonly timeoutMs?: number;
  readonly wait?: boolean;
}

/** One wait request for a session-scoped job. */
export interface JobWaitRequest {
  readonly id: string;
  readonly jobs: JobManager;
  readonly owner: string;
  readonly timeoutMs: number | undefined;
}
