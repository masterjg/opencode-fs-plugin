import * as crypto from "node:crypto";
import { boolField, closedObject, defineTool, intField, pathsField, readInput } from "../core/text-tool.js";
import { textResult } from "../core/types.js";

const Schema = closedObject({ headCount: intField("Print only this many lines (`-n`).", 1), zeroTerminated: boolField("NUL-separated records (`-z`)."), paths: pathsField("Files to shuffle. Omit to read stdin.") });
export const shufTool = defineTool("source", "shuf", "Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).", Schema, async (ctx, input, io) => {
  const { data } = await readInput(ctx, input.paths ?? [], io.stdin);
  const delimiter: "\n" | "\0" = input.zeroTerminated === true ? "\0" : "\n";
  const rows: string[] = splitRecords(data.toString("utf8"), delimiter);
  shuffleRows(rows);
  const result: string[] = input.headCount === undefined ? rows : rows.slice(0, input.headCount);
  return textResult(result.length > 0 ? `${result.join(delimiter)}${delimiter}` : "", { lines: result.length });
});

/**
 * Splits records on the delimiter and drops the trailing empty record.
 *
 * @param text - Input text.
 * @param delimiter - Record delimiter.
 * @returns The records.
 */
function splitRecords(text: string, delimiter: "\n" | "\0"): string[] {
  const rows: string[] = text.split(delimiter);
  if (rows.at(-1) === "") rows.pop();
  return rows;
}

/**
 * Shuffles records in place with Fisher-Yates.
 *
 * @param rows - Records to shuffle.
 * @returns Nothing; mutates the array.
 */
function shuffleRows(rows: string[]): void {
  for (let index: number = rows.length - 1; index > 0; index--) {
    const swap: number = crypto.randomInt(index + 1);
    const current: string = String(rows[index]);
    const other: string = String(rows[swap]);
    rows[index] = other;
    rows[swap] = current;
  }
}
