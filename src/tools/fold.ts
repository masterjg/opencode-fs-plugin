import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines, singleChunk } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { resolveReadTargets as resolveTargets, type InputTarget } from "../core/targets.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; width: TOptional<TInteger>; spaces: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to wrap. Omit to read stdin." })),
    width: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 10_000,
        description: "Maximum line width. Default: 80 (`-w`).",
      }),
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
    const targets: InputTarget[] = await resolveTargets(ctx, input.paths ?? []);
    const data: Buffer = await collect(inputStream(targets.map((target: InputTarget) : string => target.full), io.stdin));
    const width: number = input.width ?? 80;
    const output: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(singleChunk(data));
    for await (const line of lineStream) {
      const chunks: Iterable<string> = wrap(
        line.text,
        width,
        input.spaces === true,
      );
      for (const chunk of chunks) output.push(`${chunk}\n`);
    }
    return textResult(output.join(""), { lines: output.length });
  },
};

/**
 * Wraps text at a column width.
 *
 * @param text -
 * @param width -
 * @param spaces -
 * @returns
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
