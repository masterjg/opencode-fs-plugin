import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { fromErrno, type FsError } from '../core/errors.js';
import assert from 'node:assert/strict';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { SIGNALS } from '../core/procfs.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
dryRun:b?
pids:i[]
signal:l(CHLD|CONT|HUP|INT|KILL|QUIT|STOP|TERM|USR1|USR2)?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwaWRzIl0sInByb3BlcnRp
  ZXMiOnsiZHJ5UnVuIjp7ImRlc2NyaXB0aW9uIjoiUmVwb3J0IHRhcmdldHMgd2l0aG91dCBzaWduYWxsaW5nIHRoZW0uIiwidHlw
  ZSI6ImJvb2xlYW4ifSwicGlkcyI6eyJkZXNjcmlwdGlvbiI6IlByb2Nlc3MgaWRzIHRvIHNpZ25hbC4gUGlkIDAsIDEsIGFuZCBu
  ZWdhdGl2ZSBncm91cHMgYXJlIHJlamVjdGVkLiIsIm1pbkl0ZW1zIjoxLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5pbXVt
  IjoyLCJ0eXBlIjoiaW50ZWdlciJ9fSwic2lnbmFsIjp7ImRlc2NyaXB0aW9uIjoiU2lnbmFsIG5hbWUuIERlZmF1bHQ6IFRFUk0u
  IiwiYW55T2YiOlt7ImNvbnN0IjoiQ0hMRCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoiQ09OVCIsInR5cGUiOiJzdHJpbmci
  fSx7ImNvbnN0IjoiSFVQIiwidHlwZSI6InN0cmluZyJ9LHsiY29uc3QiOiJJTlQiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6
  IktJTEwiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6IlFVSVQiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6IlNUT1AiLCJ0
  eXBlIjoic3RyaW5nIn0seyJjb25zdCI6IlRFUk0iLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6IlVTUjEiLCJ0eXBlIjoic3Ry
  aW5nIn0seyJjb25zdCI6IlVTUjIiLCJ0eXBlIjoic3RyaW5nIn1dfX19
`);
const killOrThrow = function killOrThrow(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(pid, signal);
  } catch (error: unknown) {
    const mapped: FsError = fromErrno(error);
    throw mapped;
  }
};
const resolveSignal = function resolveSignal(input: Ro<InputSchemaInput>): {
  readonly name: string;
  readonly signal: NodeJS.Signals;
} {
  const name: string = input.signal ?? 'TERM';
  const signal: NodeJS.Signals | undefined = SIGNALS[name];
  assert(typeof signal !== 'undefined');
  return { name, signal };
};
const signalPids = function signalPids(input: Ro<InputSchemaInput>, signal: NodeJS.Signals): number[] {
  const signalled: number[] = [];
  for (const pid of input.pids) {
    if (!(input.dryRun ?? false)) {
      killOrThrow(pid, signal);
    }
    signalled.push(pid);
  }
  return mk(signalled, /mpv/u);
};
const dryRunReport = function dryRunReport(input: Ro<InputSchemaInput>, signalled: Ro<number[]>, name: string): string {
  if (!(input.dryRun ?? false)) {
    return '';
  }
  return `${signalled.map((pid: number): string => `would signal ${String(pid)} (${name})`).join('\n')}\n`;
};
const KILL_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNlbmQgYSBzaWduYWwgdG8gcHJvY2Vzc2VzIChgSFVQYCwgYElOVGAsIGBRVUlUYCwgYEtJTExgLCBg
  VEVSTWAsIGBVU1IxYCwgYFVTUjJgLCBgU1RPUGAsIGBDT05UYCkuIFBpZCAxIGFuZCBwcm9jZXNzIGdyb3VwcyBhcmUgbmV2ZXIg
  dGFyZ2V0ZWQuIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6ImtpbGwiLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const killTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(KILL_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<InputSchemaInput>): ToolPromise {
    await ctx.permission.assertTrusted(input.pids.map(String));
    const { name, signal }: { readonly name: string; readonly signal: NodeJS.Signals } = resolveSignal(input);
    const signalled: number[] = signalPids(input, signal);
    return textResult(dryRunReport(
      input,
      signalled,
      name,
    ), { ...{ dryRun: input.dryRun ?? false, signal: name }, ...{ signalled } });
  },
]);
