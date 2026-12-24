import { decodeSchema } from './json-schema.js';
import type { JobManager } from './jobs.js';
import type { TSchema } from '@sinclair/typebox';
export const JOB_SCHEMA: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImNhbmNlbCI6eyJkZXNj
  cmlwdGlvbiI6IkFib3J0IGEgcnVubmluZyBqb2IuIiwidHlwZSI6ImJvb2xlYW4iLCJwYXJhbXMiOltdfSwiaWQiOnsiZGVzY3Jp
  cHRpb24iOiJCYWNrZ3JvdW5kIGpvYiBpZC4iLCJ0eXBlIjoic3RyaW5nIiwicGFyYW1zIjpbXX0sImxpc3QiOnsiZGVzY3JpcHRp
  b24iOiJMaXN0IGFsbCBqb2JzLCBuZXdlc3QgZmlyc3QuIiwidHlwZSI6ImJvb2xlYW4iLCJwYXJhbXMiOltdfSwidGltZW91dE1z
  Ijp7ImRlc2NyaXB0aW9uIjoiTWF4aW11bSB3YWl0IGluIG1pbGxpc2Vjb25kcy4gRGVmYXVsdCA2MDAwMDAuIiwibWF4aW11bSI6
  NjAwMDAwLCJtaW5pbXVtIjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJ3YWl0Ijp7ImRlc2NyaXB0aW9uIjoiV2FpdCBmb3IgdGhlIGpv
  YiB0byBmaW5pc2guIiwidHlwZSI6ImJvb2xlYW4iLCJwYXJhbXMiOltdfX19
`);
export type JobInput = { readonly cancel?: boolean; readonly id?: string }
  & { readonly list?: boolean; readonly timeoutMs?: number }
  & { readonly wait?: boolean };
export type JobWaitRequest = { readonly id: string; readonly jobs: JobManager }
  & { readonly owner: string; readonly timeoutMs: number | undefined };
