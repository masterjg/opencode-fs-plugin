/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const revTool: ToolSpec<Input> = {
  name: "rev",
  description: "Reverse the characters of every line from files or stdin.",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; }, io: IO) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    const requestedPaths: string[] = input.paths ?? [];
    for (const requested of requestedPaths) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({
        requested,
        full: target.full,
        target,
      });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full), io.stdin));
    const output: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines({ async *[Symbol.asyncIterator]() : AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> { yield data; } });
    for await (const line of lineStream) {
      output.push([...line.text].reverse().join("") + (line.newline ? "\n" : ""));
    }
    return textResult(output.join(""), { lines: output.length });
  },
};
