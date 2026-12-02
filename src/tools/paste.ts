import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; delimiters: TOptional<TString>; serial: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Input files. Omit to read stdin." })),
    delimiters: Type.Optional(Type.String({ description: "Delimiter cycle. Default: tab." })),
    serial: Type.Optional(Type.Boolean({ description: "Paste one file at a time (`-s`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const pasteTool: ToolSpec<Input> = {
  name: "paste",
  description: "Merge input files line by line with a delimiter cycle (`-d`, `-s`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; delimiters?: string; serial?: boolean; }, io: IO): Promise<ToolResult> {
    const targets: Target[] = await resolveTargets(ctx, input.paths ?? []);
    const tables: string[][] = await readTables(
      ctx,
      targets,
      io,
    );
    const delimiters: string = input.delimiters === undefined || input.delimiters.length === 0 ? "\t" : input.delimiters;
    const rows: string[] = input.serial === true
      ? serialRows(tables, delimiters)
      : columnRows(tables, delimiters);
    return textResult(rows.length > 0 ? `${rows.join("\n")}\n` : "", { rows: rows.length });
  },
};

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

/**
 * Resolve the requested paths and assert access for all of them.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested paths.
 * @returns {Promise<Target[]>} Resolved targets.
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
    await ctx.permission.assert(targets.map(({ target }: Target): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * Read the input tables from stdin or the resolved targets.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Target[]} targets - Resolved targets.
 * @param {IO} io - IO streams.
 * @returns {Promise<string[][]>} Split tables in input order.
 */
async function readTables(ctx: RunContext, targets: Target[], io: IO): Promise<string[][]> {
  if (targets.length === 0) return [splitLines(await collect(inputStream([], io.stdin)))];
  return await mapLimit(
    targets.map((target: Target): string => target.full),
    ctx.concurrency,
    async (full: string): Promise<string[]> => splitLines(await collect(inputStream([full], undefined))),
    ctx.signal,
  );
}

/**
 * Join each table separately, one row per input line.
 *
 * @param {string[][]} tables - Input tables.
 * @param {string} delimiters - Delimiter cycle.
 * @returns {string[]} Output rows.
 */
function serialRows(tables: string[][], delimiters: string): string[] {
  const rows: string[] = [];
  for (const table of tables) {
    if (table.length === 0) continue;
    rows.push(
      table
        .map((line: string, index: number): string => line + (index === table.length - 1 ? "" : delimiterAt(delimiters, index)))
        .join(""),
    );
  }
  return rows;
}

/**
 * Merge the tables row by row into one output block.
 *
 * @param {string[][]} tables - Input tables.
 * @param {string} delimiters - Delimiter cycle.
 * @returns {string[]} Output rows.
 */
function columnRows(tables: string[][], delimiters: string): string[] {
  const height: number = Math.max(0, ...tables.map((table: string[]): number => table.length));
  const rows: string[] = [];
  for (let index: number = 0; index < height; index++) {
    const fields: string[] = tables.map((table: string[]): string => table[index] ?? "");
    rows.push(fields.map((field: string, column: number): string => `${field}${column === fields.length - 1 ? "" : delimiterAt(delimiters, column)}`).join(""));
  }
  return rows;
}

/**
 * @param {Buffer} data
 * @returns {string[]}
 */
function splitLines(data: Buffer): string[] {
  const rows: string[] = data.toString("utf8").split("\n");
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

/**
 * @param {string} delimiters
 * @param {number} index
 * @returns {string}
 */
function delimiterAt(delimiters: string, index: number): string {
  return delimiters.charAt(index % delimiters.length);
}
