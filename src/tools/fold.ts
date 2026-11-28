/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; width: TOptional<TInteger>; spaces: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to wrap. Omit to read stdin." })),
    width: Type.Optional(
      Type.Integer({ minimum: 1, maximum: 10_000, description: "Maximum line width. Default: 80 (`-w`)." }),
    ),
    spaces: Type.Optional(Type.Boolean({ description: "Break at spaces when possible (`-s`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const foldTool: ToolSpec<Input> = {
  name: "fold",
  description: "Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; width?: number; spaces?: boolean; }, io: IO) : Promise<ToolResult> {
    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths ?? [] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full), io.stdin));
    const width: number = input.width ?? 80;
    const output: string[] = [];
    for await (const line of (((lines({ async *[Symbol.asyncIterator]() : AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> { yield data; } }) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>)) {
      for (const chunk of (((wrap(
                               line.text,
                               width,
                               input.spaces === true,
                             ) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) output.push(`${chunk}\n`);
    }
    return textResult(output.join(""), { lines: output.length });
  },
};

/**
 * Wraps text at a column width.
 *
 * @param {string} text
 * @param {number} width
 * @param {boolean} spaces
 * @returns {string[]}
 */
export function wrap(text: string, width: number, spaces: boolean): string[] {
  if (text.length === 0) return [""];
  const chunks: string[] = [];
  let rest: string = text;
  while (rest.length > width) {
    let cut: number = width;
    if (spaces) {
      const space: number = rest.lastIndexOf(" ", width);
      if (space > 0) cut = space + 1;
    }
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
    if (spaces) rest = rest.replace(/^ +/, "");
  }
  chunks.push(rest);
  return chunks;
}
