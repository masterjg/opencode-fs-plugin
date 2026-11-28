/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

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
  async run(ctx: RunContext, input: { paths?: string[]; delimiters?: string; serial?: boolean; }, io: IO) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths ?? [] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }
    const sources: string[] | undefined = targets.length > 0
      ? targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full)
      : undefined;
    const tables: string[][] = sources === undefined
      ? [splitLines(await collect(inputStream([], io.stdin)))]
      : await mapLimit(
                sources,
                ctx.concurrency,
                async (full: string) : Promise<string[]> => splitLines(await collect(inputStream([full], undefined))),
                ctx.signal,
              );

    const delimiters: string = input.delimiters === undefined || input.delimiters.length === 0 ? "\t" : input.delimiters;
    const rows: string[] = [];
    if (input.serial === true) {
      for (const table of (((tables as unknown as Iterable<string[]>) as unknown as Iterable<string[]>) as unknown as Iterable<string[]>)) {
        if (table.length === 0) continue;
        rows.push(
          table
            .map((line: string, index: number) : string => line + (index === table.length - 1 ? "" : delimiterAt(delimiters, index)))
            .join(""),
        );
      }
    } else {
      const height: number = Math.max(0, ...tables.map((table: string[]) : number => table.length));
      for (let index: number = 0; index < height; index++) {
        const fields: string[] = [];
        for (let column: number = 0; column < tables.length; column++) {
          fields.push((tables[column] as string[])[index] ?? "");
        }
        rows.push(fields.map((field: string, column: number) : string => `${field}${column === fields.length - 1 ? "" : delimiterAt(delimiters, column)}`).join(""));
      }
    }
    return textResult(rows.length > 0 ? `${rows.join("\n")}\n` : "", { rows: rows.length });
  },
};

function splitLines(data: Buffer): string[] {
  const rows: string[] = data.toString("utf8").split("\n");
  /* v8 ignore next */
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

function delimiterAt(delimiters: string, index: number): string {
  return delimiters[index % delimiters.length] as string;
}
