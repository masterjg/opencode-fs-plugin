import { decodeSchema } from './json-schema.js';
import type { JobManager } from './jobs.js';
import type { TSchema } from '@sinclair/typebox';
export const JOB_SCHEMA: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"cancel":{"description":"Abort a running \
job.","type":"boolean","params":[]},"id":{"description":"Background job id.","type":"string","params":[]},\
"list":{"description":"List all jobs, newest first.","type":"boolean","params":[]},\
"timeoutMs":{"description":"Maximum wait in milliseconds. Default 600000.","maximum":600000,"minimum":1,\
"type":"integer"},"wait":{"description":"Wait for the job to finish.","type":"boolean","params":[]}}}
`);
export type JobInput = { readonly cancel?: boolean; readonly id?: string }
  & { readonly list?: boolean; readonly timeoutMs?: number }
  & { readonly wait?: boolean };
export type JobWaitRequest = { readonly id: string; readonly jobs: JobManager }
  & { readonly owner: string; readonly timeoutMs: number | undefined };
