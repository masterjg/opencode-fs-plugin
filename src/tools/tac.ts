import { lines, singleChunk } from "../core/stream.js";
import { blockResult, defineTool, mapLines, pathsSchema, readInput } from "../core/text-tool.js";

const Schema = pathsSchema("Files to read. Omit to read stdin.");

export const tacTool = defineTool("source", "tac", "Print files or stdin with the line order reversed.", Schema, async (ctx, input, io) => {
  const { data } = await readInput(ctx, input.paths ?? [], io.stdin);
  const rows: string[] = (await mapLines(lines(singleChunk(data)), (line): string => line.text)).reverse();
  return blockResult(rows);
});
