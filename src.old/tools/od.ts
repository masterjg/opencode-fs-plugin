import { blockResult, readInput } from '../core/text-tool.js';
import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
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
import {
  schemaArray,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    length: schemaOptional(schemaInteger({ description: 'Maximum bytes to dump.', minimum: ONE })),
    offset: schemaOptional(schemaInteger({ description: 'Start byte offset. Default: 0.', minimum: ZERO })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to dump. Omit to read stdin.' }),
    ),
    width: schemaOptional(
      schemaInteger(
        {
          description: 'Bytes per line. Default: 16.',
          maximum: NUMBER_64,
          minimum: ONE,
        },
      ),
    ),
  },
  { additionalProperties: false },
);
const hexGroups = (row: Buf): string => {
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
const runOd = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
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
};
export const odTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'od',
  'Hex dump files or stdin with offsets and an ASCII column (`-j`, `-N`, `-w`).',
  [inputSchema, runOd],
);
