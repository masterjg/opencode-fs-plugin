import { boolField, closedObject, defineTool, intField, joinedResult, mapLines, pathsField, readInputLines } from "../core/text-tool.js";

const Schema = closedObject({ width: intField("Maximum line width. Default: 80 (`-w`).", 1, 10_000), spaces: boolField("Break at spaces when possible (`-s`)."), paths: pathsField("Files to wrap. Omit to read stdin.") });
export const foldTool = defineTool("source", "fold", "Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).", Schema, async (ctx, input, io) => {
  const { stream } = await readInputLines(ctx, input.paths ?? [], io.stdin);
  const width: number = input.width ?? 80;
  const rows: string[] = await mapLines(stream, (line): readonly string[] => wrap(line.text, width, input.spaces === true).map((chunk: string): string => `${chunk}\n`));
  return joinedResult(rows);
});

/**
 * Wraps text at a column width.
 *
 * @param text - Text to wrap.
 * @param width - Maximum chunk width.
 * @param spaces - Whether to prefer breaking at spaces.
 * @returns The wrapped chunks.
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
