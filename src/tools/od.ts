import { blockResult, readInput } from '../core/text-tool.js';
import {
  EIGHT,
  FOUR,
  ONE,
  SIXTEEN,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { HEX_20, HEX_7E } from '../core/numbers-base.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import type { Buf } from '../core/readonly.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
length:i?
offset:i?
paths:s[]?
width:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"length":{"minimum":1,"description":"Maximum \
bytes to dump.","type":"integer"},"offset":{"minimum":0,"description":"Start byte offset. Default: 0.",\
"type":"integer"},"paths":{"description":"Files to dump. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"width":{"minimum":1,"maximum":64,"description":"Bytes per line. \
Default: 16.","type":"integer"}}}
`);
const hexGroups = (row: Buf): string => {
  const groups: Exclude<Extract<Exclude<Extract<string[], unknown>, never>, unknown>, never> = [];
  for (let index: Extract<number, unknown> = 0; index < row.length; index += TWO) {
    groups.push(
      row
        .subarray(index, index + TWO)
        .toString('hex')
        .padEnd(FOUR, ' '),
    );
  }
  return groups.join(' ');
};
const asciiColumn = (row: Buf): string => [...row]
  .map((byte: number): string => {
    if (byte >= HEX_20 && byte <= HEX_7E) {
      return String.fromCharCode(byte);
    }
    return '.';
  })
  .join('');
const dumpLines = (slice: Buf, offset: number, width: number): string[] => {
  const lines: string[] = [];
  for (let position: number = 0; position < slice.length; position += width) {
    const row: Buffer = slice.subarray(position, position + width);
    const padWidth: number = width * THREE;
    const hex: string = hexGroups(row).padEnd(padWidth - ONE, ' ');
    lines.push(`${(offset + position).toString(SIXTEEN).padStart(EIGHT, '0')}: ${hex}  ${asciiColumn(row)}`);
  }
  return lines;
};
const OD_META: string = `
{"description":"Hex dump files or stdin with offsets and an ASCII column (\`-j\`, \`-N\`, \`-w\`).",\
"mutates":false,"name":"od","pipeable":"source"}
`;
export const odTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(OD_META, [
  mk(inputSchema, /m1i1/u),
  async (ctx, input, io): Extract<ToolPromise, unknown> => {
    const { data } = await readInput(ctx, { input, io });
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
]);
