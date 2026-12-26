import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { fromErrno, type FsError } from '../core/errors.js';
import { ONE, TWO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaUnion,
} from '../core/schema-builder.js';
import assert from 'node:assert/strict';
import { mutatingTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import { SIGNALS } from '../core/procfs.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    dryRun: schemaOptional(schemaBoolean({ description: 'Report targets without signalling them.' })),
    pids: schemaArray(
      schemaInteger({ minimum: TWO }),
      { description: 'Process ids to signal. Pid 0, 1, and negative groups are rejected.', minItems: ONE },
    ),
    signal: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('CHLD'),
          schemaLiteral('CONT'),
          schemaLiteral('HUP'),
          schemaLiteral('INT'),
          schemaLiteral('KILL'),
          schemaLiteral('QUIT'),
          schemaLiteral('STOP'),
          schemaLiteral('TERM'),
          schemaLiteral('USR1'),
          schemaLiteral('USR2'),
        ],
        { description: 'Signal name. Default: TERM.' },
      ),
    ),
  },
  { additionalProperties: false },
);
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
  return signalled;
};
const dryRunReport = function dryRunReport(input: Ro<InputSchemaInput>, signalled: Ro<number[]>, name: string): string {
  if (!(input.dryRun ?? false)) {
    return '';
  }
  return `${signalled.map((pid: number): string => `would signal ${String(pid)} (${name})`).join('\n')}\n`;
};
export const killTool: ToolSpec<InputSchemaInput> = mutatingTool<InputSchemaInput>(
  'kill',
  'Send a signal to processes (`HUP`, `INT`, `QUIT`, `KILL`, `TERM`, `USR1`, `USR2`, `STOP`, `CONT`). '
  + 'Pid 1 and process groups are never targeted.',
  [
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
  ],
);
