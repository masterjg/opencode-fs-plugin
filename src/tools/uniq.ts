import { type Static } from "@sinclair/typebox";
import { boolField, closedObject, intField, pathsField, readInputLines } from "../core/text-tool.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

const Schema = closedObject({
  paths: pathsField("Files to read. Omit to read stdin."),
  count: boolField("Prefix each line with its count (`-c`)."),
  repeated: boolField("Only print repeated lines (`-d`)."),
  uniqueOnly: boolField("Only print unique lines (`-u`)."),
  ignoreCase: boolField("Fold case (`-i`)."),
  skipFields: intField("Skip fields when comparing (`-f`).", 0),
  skipChars: intField("Skip characters when comparing (`-s`).", 0),
});

type Input = Static<typeof Schema>;

export const uniqTool = {
  async run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
    const { stream } = await readInputLines(ctx, input.paths ?? [], io.stdin);
    const output: string[] = [];
    let previous: string | undefined;
    let count: number = 0;
    let first: string = "";
    /** flush. */
    const flush: () => void = (): void => {
      if (previous === undefined) return;
      if (input.repeated === true && count < 2) return;
      if (input.uniqueOnly === true && count > 1) return;
      output.push(`${input.count === true ? `${String(count).padStart(7)} ` : ""}${first}`);
    };
    for await (const line of stream) {
      const comparable: string = compareKey(line.text, input);
      if (comparable === previous) {
        count++;
      } else {
        flush();
        previous = comparable;
        count = 1;
        first = line.text;
      }
    }
    flush();
    return textResult(output.map((line: string) : string => `${line}\n`).join(""), { lines: output.length });
  },
  name: "uniq",
  schema: Schema,
  description: "Filter adjacent duplicate lines with Linux `uniq` semantics (`-c`, `-d`, `-u`, `-i`, `-f`, `-s`).",
  pipeable: "filter",
  mutates: false,
} satisfies ToolSpec<Input>;

/**
 * @param value -
 * @param input -
 * @returns
 */
function compareKey(value: string, input: Input): string {
  let text: string = value;
  if (input.skipFields !== undefined && input.skipFields > 0) {
    text = text.split(/\s+/).slice(input.skipFields).join(" ");
  }
  if (input.skipChars !== undefined && input.skipChars > 0) text = text.slice(input.skipChars);
  return input.ignoreCase === true ? text.toLowerCase() : text;
}
