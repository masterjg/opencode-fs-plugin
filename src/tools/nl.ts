import { type Static } from "@sinclair/typebox";
import { lines, singleChunk } from "../core/stream.js";
import { boolField, closedObject, defineTool, intField, pathsField, readInput, textField, type TextLine } from "../core/text-tool.js";
import { textResult } from "../core/types.js";

const Schema = closedObject({
  all: boolField("Number blank lines too (`-ba`)."), start: intField("First line number (`-v`). Default: 1.", 1), width: intField("Number width (`-w`). Default: 6.", 1, 20), separator: textField("Number separator (`-s`). Default: tab."), paths: pathsField("Files to read. Omit to read stdin."),
});
export const nlTool = defineTool("source", "nl", "Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).", Schema, async (ctx, input, io) => {
  const { data } = await readInput(ctx, input.paths ?? [], io.stdin);
  const result: NumberedText = await numberLines(data, input);
  return textResult(result.text, { lines: result.count });
});

interface NumberedText {
  text: string;
  count: number;
}

/**
 * Numbers the rows of the collected buffer.
 *
 * @param data - Input bytes.
 * @param input - Tool input.
 * @returns Numbered text and row count.
 */
async function numberLines(data: Buffer, input: Static<typeof Schema>): Promise<NumberedText> {
  const width: number = input.width ?? 6;
  const separator: string = input.separator ?? "\t";
  let number: number = (input.start ?? 1) - 1;
  const output: string[] = [];
  const lineStream: AsyncIterable<TextLine> = lines(singleChunk(data));
  for await (const line of lineStream) {
    const numbered: boolean = input.all === true || line.text.length > 0;
    if (numbered) number++;
    output.push(numberedRow(line, number, width, separator, numbered));
  }
  return { text: output.join(""), count: output.length };
}

/**
 * Assembles one numbered output row.
 *
 * @param line - Input line.
 * @param value - Current line number.
 * @param width - Gutter width.
 * @param separator - Number separator.
 * @param numbered - Whether this row is numbered.
 * @returns Output row.
 */
function numberedRow(line: TextLine, value: number, width: number, separator: string, numbered: boolean): string {
  const prefix: string = linePrefix(value, width, separator, numbered);
  return prefix + line.text + (line.newline ? "\n" : "");
}

/**
 * Renders the line-number gutter.
 *
 * @param value - Current line number.
 * @param width - Gutter width.
 * @param separator - Number separator.
 * @param numbered - Whether this row is numbered.
 * @returns Gutter text.
 */
function linePrefix(value: number, width: number, separator: string, numbered: boolean): string {
  return numbered
    ? `${String(value).padStart(width)}${separator}`
    : " ".repeat(width + separator.length);
}
