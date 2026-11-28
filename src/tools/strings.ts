/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; minLength: TOptional<TInteger>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to scan. Omit to read stdin." })),
    minLength: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 255,
        description: "Minimum printable run length. Default: 4.",
      }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const stringsTool: ToolSpec<Input> = {
  name: "strings",
  description:
    "Extract printable ASCII runs from binary files or stdin (`-n` minimum length).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { minLength?: number; paths?: string[]; }, io: IO) : Promise<ToolResult> {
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
    const minLength: number = input.minLength ?? 4;

    if (targets.length === 0) {
      const data: Buffer<ArrayBufferLike> = await collect(inputStream([], io.stdin));
      return textResult(extract(data, minLength), { files: 0 });
    }

    const chunks: string[] = await mapLimit(
                                     targets,
                                     ctx.concurrency,
                                     async ({ full }: { requested: string; full: string; target: ResolvedTarget; }) : Promise<string> => {
      return extract(await collect(inputStream([full], undefined)), minLength);
    },
                                     ctx.signal,
                                   );
    return textResult(chunks.join(""), { files: targets.length });
  },
};

function extract(data: Buffer, minLength: number): string {
  const text: string = data.toString("latin1");
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${minLength},}`, "g")) ?? [];
  return matches.length === 0 ? "" : `${matches.join("\n")}\n`;
}
