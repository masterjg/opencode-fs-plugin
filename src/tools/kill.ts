import { fromErrno, type FsError } from '../core/errors.js';
import { ONE, TWO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TLiteral,
  TObject,
  TOptional,
  TUnion,
} from '@sinclair/typebox';
import assert from 'node:assert/strict';
import type { DeepReadonly } from '../core/readonly.js';
import { SIGNALS } from '../core/procfs.js';
import { typebox } from '../core/typebox.js';
const PID_LIST: TArray<TInteger> = typebox.array(typebox.integer({ minimum: TWO }), {
  description: 'Process ids to signal. Pid 0, 1, and negative groups are rejected.',
  minItems: ONE,
});
const SIGNAL_FIELD: TOptional<TUnion<TLiteral<string>[]>> = typebox.optional(
  typebox.union(
    Object.keys(SIGNALS).map((name: string): TLiteral<string> => typebox.literal(name)),
    { description: 'Signal name. Default: TERM.' },
  ),
);
const DRY_RUN_FIELD: TOptional<TBoolean> = typebox.optional(
  typebox.boolean({ description: 'Report targets without signalling them.' }),
);
const CLOSED: { readonly additionalProperties: false } = { additionalProperties: false };
const inputSchema: TObject<{
  dryRun: TOptional<TBoolean>;
  pids: TArray<TInteger>;
  signal: TOptional<TUnion<TLiteral<string>[]>>;
}> = typebox.object(
  {
    dryRun: DRY_RUN_FIELD,
    pids: PID_LIST,
    signal: SIGNAL_FIELD,
  },
  CLOSED,
);
const KILL_DESCRIPTION: string
  = 'Send a signal to processes (`HUP`, `INT`, `QUIT`, `KILL`, `TERM`, `USR1`, `USR2`, `STOP`, `CONT`). '
    + 'Pid 1 and process groups are never targeted.';

/**
 * Signals one process.
 *
 * @param pid - Target process id.
 * @param signal - Resolved Node.js signal name.
 * @returns Nothing; an errno failure is rethrown as a tool error.
 */
const killOrThrow = function killOrThrow(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(pid, signal);
  } catch (error: unknown) {
    const mapped: FsError = fromErrno(error);
    throw mapped;
  }
};
const resolveSignal = function resolveSignal(input: DeepReadonly<Static<typeof inputSchema>>): {
  readonly name: string;
  readonly signal: NodeJS.Signals;
} {
  const name: string = input.signal ?? 'TERM';
  const signal: NodeJS.Signals | undefined = SIGNALS[name];
  assert(typeof signal !== 'undefined');
  return { name, signal };
};

const signalPids = function signalPids(
  input: DeepReadonly<Static<typeof inputSchema>>,
  signal: NodeJS.Signals,
): number[] {
  const signalled: number[] = [];
  for (const pid of input.pids) {
    if (!(input.dryRun ?? false)) {
      killOrThrow(pid, signal);
    }
    signalled.push(pid);
  }
  return signalled;
};

const dryRunReport = function dryRunReport(
  input: DeepReadonly<Static<typeof inputSchema>>,
  signalled: DeepReadonly<number[]>,
  name: string,
): string {
  if (!(input.dryRun ?? false)) {
    return '';
  }
  return `${signalled.map((pid: number): string => `would signal ${String(pid)} (${name})`).join('\n')}\n`;
};

export const killTool: ToolSpec<Static<typeof inputSchema>> = {
  description: KILL_DESCRIPTION,
  mutates: true,
  name: 'kill',
  pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Static<typeof inputSchema>>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(input.pids.map(String));
    const { name, signal }: { readonly name: string; readonly signal: NodeJS.Signals } = resolveSignal(input);
    const signalled: number[] = signalPids(input, signal);
    return textResult(dryRunReport(
      input,
      signalled,
      name,
    ), {
      dryRun: input.dryRun ?? false,
      signal: name,
      signalled,
    });
  },
  schema: inputSchema,
};
