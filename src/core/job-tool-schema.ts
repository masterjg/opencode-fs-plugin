import { NUMBER_600000, ONE } from './numbers.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from './schema-builder.js';
import type { JobManager } from './jobs.js';

export const JOB_SCHEMA = schemaObject(
  {
    cancel: schemaOptional(schemaBoolean({ description: 'Abort a running job.', params: [] })),
    id: schemaOptional(schemaString({ description: 'Background job id.', params: [] })),
    list: schemaOptional(schemaBoolean({ description: 'List all jobs, newest first.', params: [] })),
    timeoutMs: schemaOptional(
      schemaInteger(
        {
          description: 'Maximum wait in milliseconds. Default 600000.',
          maximum: NUMBER_600000,
          minimum: ONE,
        },
      ),
    ),
    wait: schemaOptional(schemaBoolean({ description: 'Wait for the job to finish.', params: [] })),
  },
  { additionalProperties: false },
);
export type JobInput = { readonly cancel?: boolean; readonly id?: string }
  & { readonly list?: boolean; readonly timeoutMs?: number }
  & { readonly wait?: boolean };
export type JobWaitRequest = { readonly id: string; readonly jobs: JobManager }
  & { readonly owner: string; readonly timeoutMs: number | undefined };
