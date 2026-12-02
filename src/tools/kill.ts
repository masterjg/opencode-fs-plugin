import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TUnion } from "@sinclair/typebox";
import assert from "node:assert/strict";
import { fromErrno, type FsError } from "../core/errors.js";
import { SIGNALS } from "../core/procfs.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const PID_LIST: TArray<TInteger> = Type.Array(Type.Integer({ minimum: 2 }), {
  minItems: 1,
  description: "Process ids to signal. Pid 0, 1, and negative groups are rejected.",
});

const SIGNAL_FIELD: TOptional<TUnion<TLiteral<string>[]>> = Type.Optional(
  Type.Union(
    Object.keys(SIGNALS).map((name: string): TLiteral<string> => Type.Literal(name)),
    { description: "Signal name. Default: TERM." },
  ),
);

const DRY_RUN_FIELD: TOptional<TBoolean> = Type.Optional(
  Type.Boolean({ description: "Report targets without signalling them." }),
);

const CLOSED: { readonly additionalProperties: false } = { additionalProperties: false };

const Schema: TObject<{ pids: TArray<TInteger>; signal: TOptional<TUnion<TLiteral<string>[]>>; dryRun: TOptional<TBoolean>; }> = Type.Object(
  {
    pids: PID_LIST,
    signal: SIGNAL_FIELD,
    dryRun: DRY_RUN_FIELD,
  },
  CLOSED,
);

const KILL_DESCRIPTION: string =
  "Send a signal to processes (`HUP`, `INT`, `QUIT`, `KILL`, `TERM`, `USR1`, `USR2`, `STOP`, `CONT`). " +
  "Pid 1 and process groups are never targeted.";

export const killTool: ToolSpec<Static<typeof Schema>> = {
  name: "kill",
  description: KILL_DESCRIPTION,
  pipeable: false,
  mutates: true,
  schema: Schema,
  async run(ctx: RunContext, input: Static<typeof Schema>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(input.pids.map(String));
    const name: string = input.signal ?? "TERM";
    const signal: NodeJS.Signals | undefined = SIGNALS[name];
    assert(signal !== undefined);
    const signalled: number[] = [];
    for (const pid of input.pids) {
      if (input.dryRun !== true) killOrThrow(pid, signal);
      signalled.push(pid);
    }
    return textResult(
      input.dryRun === true ? signalled.map((pid: number) : string => `would signal ${String(pid)} (${name})`).join("\n") + "\n" : "",
      {
        signalled,
        signal: name,
        dryRun: input.dryRun === true,
      },
    );
  },
};

/**
 * @param pid - Target process id.
 * @param signal - Resolved Node.js signal name.
 * @returns Nothing; an errno failure is rethrown as a tool error.
 */
function killOrThrow(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(pid, signal);
  } catch (error: unknown) {
    const mapped: FsError = fromErrno(error);
    throw mapped;
  }
}
