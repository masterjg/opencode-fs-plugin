import * as path from 'node:path';
import {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  type ExecOutcome,
  executeCommand,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  type PolicyDocument,
  proxyGapReason,
  resolveExecutable,
} from './command-exec.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  envEntryString,
  optionEntries,
  resolveCommandPaths,
} from './command-paths.js';
import { decodeSchema } from '../core/json-schema.js';
import type { EnvFileSource } from '../core/env-file.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
export {
  addCommandRoots,
  blockedHint,
  discoverExternalPaths,
  filterViolations,
  isSafeExecName,
  isSandboxBlocked,
  proxyGapReason,
  resolveExecutable,
};
export type { ExecOutcome, PolicyDocument };
export * from './command-exports-0.js';
export { resolveCommandPaths };
export const resolveCommandEnvFiles = (raw: unknown, projectRoot: string): EnvFileSource[] => {
  const entries: readonly unknown[] = optionEntries(raw, 'commandEnvFiles must be an array of .env file paths.');
  const seen: Set<string> = new Set<string>();
  const files: EnvFileSource[] = [];
  for (const [index, entry] of entries.entries()) {
    const full: string = path.resolve(projectRoot, envEntryString(entry, 'commandEnvFiles'));
    if (seen.has(full)) {
      continue;
    }
    seen.add(full);
    files.push({ index, path: full });
  }
  return files;
};
type InputSchemaSpec = `
args:s[]?
command:s
cwd:s?
envVars:r(u)?
stdin:s?
timeoutMs:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJjb21tYW5kIl0sInByb3Bl
  cnRpZXMiOnsiYXJncyI6eyJkZXNjcmlwdGlvbiI6IkFyZ3VtZW50cyBwYXNzZWQgdmVyYmF0aW0gdG8gdGhlIGV4ZWN1dGFibGUu
  IiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsidHlwZSI6InN0cmluZyJ9fSwiY29tbWFuZCI6eyJkZXNjcmlwdGlvbiI6IkFsbG93
  bGlzdGVkIGV4ZWN1dGFibGUgbmFtZSwgd2l0aG91dCBhIHBhdGggb3Igc2hlbGwgc3ludGF4LiIsIm1pbkxlbmd0aCI6MSwidHlw
  ZSI6InN0cmluZyJ9LCJjd2QiOnsiZGVzY3JpcHRpb24iOiJXb3JraW5nIGRpcmVjdG9yeSBpbnNpZGUgdGhlIHByb2plY3QuIERl
  ZmF1bHQ6IHByb2plY3Qgcm9vdC4iLCJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifSwiZW52VmFycyI6eyJkZXNjcmlwdGlv
  biI6Ik9iamVjdCBtYXBwaW5nIGVudmlyb25tZW50IHZhcmlhYmxlIG5hbWVzIHRvIHN0cmluZyB2YWx1ZXMuIFNoYWxsb3cgcGVy
  LWNhbGwgb3ZlcmxheSBvbiB0aGUgcGx1Z2luIGBjb21tYW5kRW52VmFyc2AgYW5kIGBjb21tYW5kRW52RmlsZXNgIHZhbHVlczog
  c2FtZSBuYW1lIG92ZXJyaWRlcywgdW5zcGVjaWZpZWQgdmFsdWVzIHJlbWFpbi4gU2FtZSBydWxlcyBhcyB0aGUgcGx1Z2luIG9w
  dGlvbjsgYFBBVEhgIGFuZCBgVE1QRElSYCBhcmUgcmVmdXNlZC4iLCJ0eXBlIjoib2JqZWN0IiwicGF0dGVyblByb3BlcnRpZXMi
  OnsiXltcXHNcXFNdKiQiOnt9fX0sInN0ZGluIjp7ImRlc2NyaXB0aW9uIjoiVGV4dCBmb3Igc3RkaW4gd2hlbiB0aGUgdG9vbCBp
  cyBub3QgdXNlZCBpbiBhIHBpcGUuIiwidHlwZSI6InN0cmluZyJ9LCJ0aW1lb3V0TXMiOnsiZGVzY3JpcHRpb24iOiJUaW1lb3V0
  IGluIG1pbGxpc2Vjb25kcy4gRGVmYXVsdDogMTIwMDAwLiIsIm1heGltdW0iOjYwMDAwMCwibWluaW11bSI6MTAwLCJ0eXBlIjoi
  aW50ZWdlciJ9fX0=
`);
const COMMAND_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlJ1biBhbiBleGVjdXRhYmxlIGFsbG93ZWQgYnkgZnNfY29tbWFuZCBpbiBhIHByb2NhZ2Ugc2FuZGJv
  eCB3aXRob3V0IGEgc2hlbGwuIERpcmVjdCBjYWxscyByZXR1cm4gSlNPTjsgcGlwZSBzdGFnZXMgcGFzcyByYXcgc3Rkb3V0LiBB
  biBvcHRpb25hbCBwZXItY2FsbCBgZW52VmFyc2Agb3ZlcndyaXRlcyBzZWxlY3RlZCBwbHVnaW4gYGNvbW1hbmRFbnZWYXJzYCBv
  ciBgY29tbWFuZEVudkZpbGVzYCB2YWx1ZXMgZm9yIHRoaXMgaW52b2NhdGlvbiBvbmx5LiBUcnVzdGVkIGV4ZWN1dGFibGUgZGly
  ZWN0b3JpZXMgY29uZmlndXJlZCBieSB0aGUgcGx1Z2luIGBjb21tYW5kUGF0aHNgIG9wdGlvbiBhcmUgc2VhcmNoZWQgYmVmb3Jl
  IFBBVEg7IHRoZXkgYXJlIG5vdCBwZXItY2FsbCBhcmd1bWVudHMuIE5ldHdvcmsgZWdyZXNzIHVzZXMgcHJvY2FnZSdzIHBlci1y
  dW4gcHJveHkgKHRyYW5zcGFyZW50IGZvciBwcm94eS11bmF3YXJlIFRDUCBvbiBMaW51eCB0aWVyIFQxKSBhbmQgYXNrcyBmc19j
  b21tYW5kX25ldHdvcmsgZm9yIGVhY2ggZmxvdydzIGhvc3Q7IElQdjQgVENQIGlzIHN1cHBvcnRlZCwgd2hpbGUgbm9uLUROUyBV
  RFAvUVVJQyBhbmQgSVB2NiBBQUFBLW9ubHkgdHJhbnNwYXJlbnQgcGF0aHMgYXJlIHVuc3VwcG9ydGVkLiIsIm11dGF0ZXMiOnRy
  dWUsIm5hbWUiOiJjb21tYW5kIiwicGlwZWFibGUiOiJmaWx0ZXIifQ==
`;
export const commandTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(COMMAND_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise {
    return await executeCommand(
      ctx,
      input,
      io,
    );
  },
]);
