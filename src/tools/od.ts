import { blockResult, closedObject, defineTool, intField, pathsField, readInput } from "../core/text-tool.js";

const Schema = closedObject({
  offset: intField("Start byte offset. Default: 0.", 0), length: intField("Maximum bytes to dump.", 1), width: intField("Bytes per line. Default: 16.", 1, 64), paths: pathsField("Files to dump. Omit to read stdin."),
});
export const odTool = defineTool("source", "od", "Hex dump files or stdin with offsets and an ASCII column (`-j`, `-N`, `-w`).", Schema, async (ctx, input, io) => {
  const { data } = await readInput(ctx, input.paths ?? [], io.stdin);
  const offset: number = input.offset ?? 0;
  const end: number = input.length === undefined ? data.length : Math.min(data.length, offset + input.length);
  const slice: Buffer = data.subarray(offset, end);
  const lines: string[] = dumpLines(slice, offset, input.width ?? 16);
  return blockResult(lines, { bytes: slice.length });
});

/**
 * Renders the hex dump rows of one slice.
 *
 * @param slice - Bytes to dump.
 * @param offset - Byte offset of the slice.
 * @param width - Bytes per row.
 * @returns Dump rows.
 */
function dumpLines(slice: Buffer, offset: number, width: number): string[] {
  const lines: string[] = [];
  for (let position: number = 0; position < slice.length; position += width) {
    const row: Buffer = slice.subarray(position, position + width);
    const hex: string = hexGroups(row).padEnd(width * 3 - 1, " ");
    lines.push(`${(offset + position).toString(16).padStart(8, "0")}: ${hex}  ${asciiColumn(row)}`);
  }
  return lines;
}

/**
 * Renders the two-byte hex groups of one row.
 *
 * @param row - Row bytes.
 * @returns Space-separated hex groups.
 */
function hexGroups(row: Buffer): string {
  const groups: string[] = [];
  for (let index: number = 0; index < row.length; index += 2) {
    groups.push(row.subarray(index, index + 2).toString("hex").padEnd(4, " "));
  }
  return groups.join(" ");
}

/**
 * Renders the printable ASCII column of one row.
 *
 * @param row - Row bytes.
 * @returns ASCII column.
 */
function asciiColumn(row: Buffer): string {
  return [...row].map((byte: number): string => (byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : ".")).join("");
}
