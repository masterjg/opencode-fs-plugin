import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as crypto from "node:crypto";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; headCount: TOptional<TInteger>; zeroTerminated: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to shuffle. Omit to read stdin." })),
    headCount: Type.Optional(Type.Integer({ minimum: 1, description: "Print only this many lines (`-n`)." })),
    zeroTerminated: Type.Optional(Type.Boolean({ description: "NUL-separated records (`-z`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const shufTool: ToolSpec<Input> = {
  name: "shuf",
  description: "Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; headCount?: number; zeroTerminated?: boolean; }, io: IO) : Promise<ToolResult> {
    const requestedPaths: string[] = input.paths ?? [];
    const targets: Target[] = await resolveTargets(ctx, requestedPaths);
    const data: Buffer = await collect(inputStream(targets.map((target: Target) : string => target.full), io.stdin));
    const delimiter: "\n" | "\0" = input.zeroTerminated === true ? "\0" : "\n";
    const rows: string[] = splitRecords(data.toString("utf8"), delimiter);
    shuffleRows(rows);
    const result: string[] = input.headCount === undefined ? rows : rows.slice(0, input.headCount);
    return textResult(result.length > 0 ? `${result.join(delimiter)}${delimiter}` : "", { lines: result.length });
  },
};

/**
 * @param {RunContext} ctx
 * @param {string[]} paths
 * @returns {Promise<Target[]>}
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * @param {string} text
 * @param {"\0" | "\n"} delimiter
 * @returns {string[]}
 */
function splitRecords(text: string, delimiter: "\n" | "\0"): string[] {
  const rows: string[] = text.split(delimiter);
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

/**
 * @param {string[]} rows
 */
function shuffleRows(rows: string[]): void {
  for (let index: number = rows.length - 1; index > 0; index--) {
    const swap: number = crypto.randomInt(index + 1);
    const current: string = String(rows[index]);
    const other: string = String(rows[swap]);
    rows[index] = other;
    rows[swap] = current;
  }
}
