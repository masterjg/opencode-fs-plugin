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
{"additionalProperties":false,"type":"object","required":["pids"],\
"properties":{"dryRun":{"description":"Report targets without signalling them.","type":"boolean"},\
"pids":{"description":"Process ids to signal. Pid 0, 1, and negative groups are rejected.","minItems":1,\
"type":"array","items":{"minimum":2,"type":"integer"}},"signal":{"description":"Signal name. Default: \
TERM.","anyOf":[{"const":"CHLD","type":"string"},{"const":"CONT","type":"string"},{"const":"HUP",\
"type":"string"},{"const":"INT","type":"string"},{"const":"KILL","type":"string"},{"const":"QUIT",\
"type":"string"},{"const":"STOP","type":"string"},{"const":"TERM","type":"string"},{"const":"USR1",\
"type":"string"},{"const":"USR2","type":"string"}]}}}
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
{"description":"Send a signal to processes (\`HUP\`, \`INT\`, \`QUIT\`, \`KILL\`, \`TERM\`, \`USR1\`, \
\`USR2\`, \`STOP\`, \`CONT\`). Pid 1 and process groups are never targeted.","mutates":true,"name":"kill",\
"pipeable":false}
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
