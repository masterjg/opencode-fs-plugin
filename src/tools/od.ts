import {
  blockResult,
  closedObject,
  defineTool,
  intField,
  pathsField,
  readInput,
} from '../core/text-tool.js';
import {
  EIGHT,
  FOUR,
  NUMBER_64,
  ONE,
  SIXTEEN,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { HEX_20, HEX_7E } from '../core/numbers-base.js';
import type { DeepReadonly } from '../core/readonly.js';

const inputSchema = closedObject({
  length: intField('Maximum bytes to dump.', ONE),
  offset: intField('Start byte offset. Default: 0.', ZERO),
  paths: pathsField('Files to dump. Omit to read stdin.'),
  width: intField(
    'Bytes per line. Default: 16.',
    ONE,
    NUMBER_64,
  ),
});

/**
 * Renders the two-byte hex groups of one row.
 *
 * @param row - Row bytes.
 * @returns Space-separated hex groups.
 */
const hexGroups = (row: DeepReadonly<Buffer>): string => {
  const groups: string[] = [];
  for (let index: number = 0; index < row.length; index += TWO) {
    groups.push(
      row
        .subarray(index, index + TWO)
        .toString('hex')
        .padEnd(FOUR, ' '),
    );
  }
  return groups.join(' ');
};

/**
 * Renders the printable ASCII column of one row.
 *
 * @param row - Row bytes.
 * @returns ASCII column.
 */
const asciiColumn = (row: DeepReadonly<Buffer>): string => [...row]
  .map((byte: number): string => {
    if (byte >= HEX_20 && byte <= HEX_7E) {
      return String.fromCharCode(byte);
    }
    return '.';
  })
  .join('');

/**
 * Renders the hex dump rows of one slice.
 *
 * @param slice - Bytes to dump.
 * @param offset - Byte offset of the slice.
 * @param width - Bytes per row.
 * @returns Dump rows.
 */
const dumpLines = (slice: DeepReadonly<Buffer>, offset: number, width: number): string[] => {
  const lines: string[] = [];
  for (let position: number = 0; position < slice.length; position += width) {
    const row: Buffer = slice.subarray(position, position + width);
    const padWidth: number = width * THREE;
    const hex: string = hexGroups(row).padEnd(padWidth - ONE, ' ');
    lines.push(`${(offset + position).toString(SIXTEEN).padStart(EIGHT, '0')}: ${hex}  ${asciiColumn(row)}`);
  }
  return lines;
};
export const odTool = defineTool(
  'source',
  'od',
  'Hex dump files or stdin with offsets and an ASCII column (`-j`, `-N`, `-w`).',
  inputSchema,
  async (ctx, input, io) => {
    const { data } = await readInput(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const offset: number = input.offset ?? ZERO;
    const end: number
      = typeof input.length === 'undefined' ? data.length : Math.min(data.length, offset + input.length);
    const slice: Buffer = data.subarray(offset, end);
    const lines: string[] = dumpLines(
      slice,
      offset,
      input.width ?? SIXTEEN,
    );
    return blockResult(lines, { bytes: slice.length });
  },
);
