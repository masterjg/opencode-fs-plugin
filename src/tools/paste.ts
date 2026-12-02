import { splitLines } from "../core/format.js";
import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { blockResult, boolField, closedObject, defineTool, pathsField, textField } from "../core/text-tool.js";
import type { IO, RunContext } from "../core/types.js";
import { resolveReadTargets, type InputTarget } from "../core/targets.js";

const Schema = closedObject({
  delimiters: textField("Delimiter cycle. Default: tab."), serial: boolField("Paste one file at a time (`-s`)."), paths: pathsField("Input files. Omit to read stdin."),
});
export const pasteTool = defineTool("source", "paste", "Merge input files line by line with a delimiter cycle (`-d`, `-s`).", Schema, async (ctx, input, io) => {
  const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
  const tables: string[][] = await readTables(ctx, targets, io);
  const delimiters: string = input.delimiters === undefined || input.delimiters.length === 0 ? "\t" : input.delimiters;
  const rows: string[] = pasteRows(tables, delimiters, input.serial === true);
  return blockResult(rows, { rows: rows.length });
});

/**
 * Reads the input tables from stdin or the resolved targets.
 *
 * @param ctx - Run context.
 * @param targets - Resolved targets.
 * @param io - IO streams.
 * @returns Split tables in input order.
 */
async function readTables(ctx: RunContext, targets: InputTarget[], io: IO): Promise<string[][]> {
  if (targets.length === 0) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return [splitLines(data.toString("utf8"))];
  }
  return await mapLimit(
    targets.map((target: InputTarget): string => target.full),
    ctx.concurrency,
    async (full: string): Promise<string[]> => {
      const data: Buffer = await collect(inputStream([full], undefined));
      return splitLines(data.toString("utf8"));
    },
    ctx.signal,
  );
}

/**
 * Joins one table into a single row, inserting delimiters between fields.
 *
 * @param fields - Fields of the current row.
 * @param delimiters - Cycling output delimiters.
 * @returns One joined paste row.
 */
function joinRow(fields: string[], delimiters: string): string {
  return fields
    .map((field: string, column: number): string => `${field}${column === fields.length - 1 ? "" : delimiterAt(delimiters, column)}`)
    .join("");
}

/**
 * Joins the tables as serial rows or as merged columns.
 *
 * @param tables - Input tables.
 * @param delimiters - Delimiter cycle.
 * @param serial - Whether each table becomes one row.
 * @returns Output rows.
 */
function pasteRows(tables: string[][], delimiters: string, serial: boolean): string[] {
  if (serial) return tables.filter((table: string[]): boolean => table.length > 0).map((table: string[]): string => joinRow(table, delimiters));
  const height: number = Math.max(0, ...tables.map((table: string[]): number => table.length));
  return Array.from({ length: height }, (_unused: unknown, index: number): string => joinRow(tables.map((table: string[]): string => table[index] ?? ""), delimiters));
}

/**
 * Selects one delimiter by its position in the cycle.
 *
 * @param delimiters - Delimiter cycle.
 * @param index - Zero-based column index.
 * @returns The delimiter character.
 */
function delimiterAt(delimiters: string, index: number): string {
  return delimiters.charAt(index % delimiters.length);
}
