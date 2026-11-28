/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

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

export const shufTool: ToolSpec<Input> = {
  name: "shuf",
  description: "Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; headCount?: number; zeroTerminated?: boolean; }, io: IO) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths ?? [] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full), io.stdin));
    const delimiter: "\n" | "\0" = input.zeroTerminated === true ? "\0" : "\n";
    const rows: string[] = data.toString("utf8").split(delimiter);
    /* v8 ignore next */
    if (rows.at(-1) === "") rows.pop();
    for (let index: number = rows.length - 1; index > 0; index--) {
      const swap: number = crypto.randomInt(index + 1);
      [rows[index], rows[swap]] = [rows[swap] as string, rows[index] as string];
    }
    const result: string[] = input.headCount === undefined ? rows : rows.slice(0, input.headCount);
    return textResult(result.length > 0 ? `${result.join(delimiter)}${delimiter}` : "", { lines: result.length });
  },
};
