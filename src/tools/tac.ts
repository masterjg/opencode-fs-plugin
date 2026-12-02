import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream, lines, singleChunk } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { resolveReadTargets as resolveTargets, type InputTarget } from "../core/targets.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const tacTool: ToolSpec<Input> = {
  name: "tac",
  description: "Print files or stdin with the line order reversed.",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; }, io: IO) : Promise<ToolResult> {
    const targets: InputTarget[] = await resolveTargets(ctx, input.paths ?? []);
    const data: Buffer = await collect(inputStream(targets.map((target: InputTarget) : string => target.full), io.stdin));
    const rows: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(singleChunk(data));
    for await (const line of lineStream) rows.push(line.text);
    rows.reverse();
    return textResult(rows.length > 0 ? `${rows.join("\n")}\n` : "", { lines: rows.length });
  },
};
