import { type Static } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { codePoints } from "../core/format.js";
import { boolField, closedObject, defineTool, mapLines, newlineResult, pathsField, readInputLines, textField, type TextLine } from "../core/text-tool.js";

const Schema = closedObject({
  fields: textField("Field list, e.g. 1,3-5 (`-f`)."), characters: textField("Character list (`-c`)."), bytes: textField("Byte list (`-b`)."), delimiter: textField("Input field delimiter (`-d`). Default: tab."), outputDelimiter: textField("Output field delimiter (`--output-delimiter`)."), complement: boolField("Select the complement (`--complement`)."), onlyDelimited: boolField("Print lines without the delimiter unchanged (`-s`)."), paths: pathsField("Files to read. Omit to read stdin."),
});

type CutMode = "fields" | "chars" | "bytes";

export const cutTool = defineTool("filter", "cut", "Select fields, characters or bytes with Linux `cut` semantics (`-f`, `-c`, `-b`, `-d`, `--complement`, `--output-delimiter`, `-s`).", Schema, async (ctx, input, io) => {
  const { mode, spec }: { mode: CutMode; spec: string } = selectMode(input);
  const ranges: { start: number; end: number }[] = parseRanges(spec);
  const { stream } = await readInputLines(ctx, input.paths ?? [], io.stdin);
  const rows: string[] = await mapLines(stream, (line: TextLine): string => cutLine(line.text, mode, input, ranges));
  return newlineResult(rows);
});

/**
 * Picks the selection mode and its field list. The order follows the tool's
 * documented precedence: fields, then characters, then bytes.
 *
 * @param input - Tool input.
 * @returns The chosen mode and its range expression.
 */
function selectMode(input: Static<typeof Schema>): { mode: CutMode; spec: string } {
  if (input.fields !== undefined) return { mode: "fields", spec: input.fields };
  if (input.characters !== undefined) return { mode: "chars", spec: input.characters };
  if (input.bytes !== undefined) return { mode: "bytes", spec: input.bytes };
  throw new FsError("cut requires fields, characters, or bytes.", "invalid");
}

/**
 * Cuts one line by fields, characters or bytes.
 *
 * @param text - Input line text.
 * @param mode - Selection mode.
 * @param input - Tool input.
 * @param ranges - Parsed selection ranges.
 * @returns The selected text.
 */
function cutLine(text: string, mode: CutMode, input: Static<typeof Schema>, ranges: { start: number; end: number }[]): string {
  if (mode !== "fields") return select(unitsOf(text, mode), ranges, input.complement === true).join("");
  const delimiter: string = input.delimiter ?? "\t";
  if (input.onlyDelimited === true && !text.includes(delimiter)) return text;
  const fields: string[] = text.split(delimiter);
  return select(fields, ranges, input.complement === true).join(input.outputDelimiter ?? delimiter);
}

/**
 * Splits a line into character or byte units.
 *
 * @param text - Input line text.
 * @param mode - Character or byte mode.
 * @returns The selectable units.
 */
function unitsOf(text: string, mode: CutMode): string[] {
  return mode === "chars" ? codePoints(text) : [...Buffer.from(text, "utf8")].map((byte: number): string => String.fromCharCode(byte));
}

/**
 * Parses cut-style field or character ranges.
 *
 * @param value - Range expression.
 * @returns Inclusive one-based ranges.
 */
function parseRanges(value: string): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  for (const part of value.split(",")) {
    if (part.length === 0) continue;
    const match: RegExpExecArray | null = /^(\d+)(?:-(\d*))?$/.exec(part);
    if (!match) throw new FsError(`Invalid field list: ${value}`, "invalid");
    const start: number = Number(match[1]);
    const end: number = rangeEnd(start, match[2]);
    if (start < 1 || end < start) throw new FsError(`Invalid field range: ${part}`, "invalid");
    ranges.push({ start, end });
  }
  if (ranges.length === 0) throw new FsError(`Invalid field list: ${value}`, "invalid");
  return ranges;
}

/**
 * Resolves the inclusive end of one range.
 *
 * @param start - One-based range start.
 * @param endText - End text when present.
 * @returns The inclusive end, or infinity for an open range.
 */
function rangeEnd(start: number, endText: string | undefined): number {
  if (endText === undefined) return start;
  if (endText === "") return Number.POSITIVE_INFINITY;
  return Number(endText);
}

/**
 * Filters units by the ranges and the complement flag.
 *
 * @param items - Selectable units.
 * @param ranges - Selected ranges.
 * @param complement - Whether to invert the selection.
 * @returns The selected units.
 */
function select<T>(items: T[], ranges: { start: number; end: number }[], complement: boolean): T[] {
  const output: T[] = [];
  for (let index: number = 0; index < items.length; index++) {
    const position: number = index + 1;
    const selected: boolean = ranges.some((range: { start: number; end: number }): boolean => position >= range.start && position <= range.end);
    if (selected !== complement) output.push(items[index] as T);
  }
  return output;
}
