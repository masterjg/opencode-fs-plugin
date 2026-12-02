import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TObject, TOptional, TString } from "@sinclair/typebox";
import { codePoints } from "../core/format.js";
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

export const revTool: ToolSpec<Input> = {
  name: "rev",
  description: "Reverse the characters of every line from files or stdin.",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; }, io: IO) : Promise<ToolResult> {
    const targets: InputTarget[] = await resolveTargets(ctx, input.paths ?? []);
    const data: Buffer = await collect(inputStream(targets.map((target: InputTarget) : string => target.full), io.stdin));
    const output: string[] = [];
    const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(singleChunk(data));
    for await (const line of lineStream) {
      output.push(codePoints(line.text).reverse().join("") + (line.newline ? "\n" : ""));
    }
    return textResult(output.join(""), { lines: output.length });
  },
};
