import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import { resolveReadTargets as resolveTargets, type InputTarget } from "../core/targets.js";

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
    const targets: InputTarget[] = await resolveTargets(ctx, input.paths ?? []);
    const minLength: number = input.minLength ?? 4;

    if (targets.length === 0) {
      const data: Buffer = await collect(inputStream([], io.stdin));
      return textResult(extract(data, minLength), { files: 0 });
    }

    const chunks: string[] = await mapLimit(
      targets,
      ctx.concurrency,
      async ({ full }: InputTarget) : Promise<string> => {
      return extract(await collect(inputStream([full], undefined)), minLength);
    },
      ctx.signal,
    );
    return textResult(chunks.join(""), { files: targets.length });
  },
};

/**
 * @param data -
 * @param minLength -
 * @returns
 */
function extract(data: Buffer, minLength: number): string {
  const text: string = data.toString("latin1");
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, "g")) ?? [];
  return matches.length === 0 ? "" : `${matches.join("\n")}\n`;
}
