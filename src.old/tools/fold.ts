import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  joinedResult,
  mapLines,
  readInputLines,
} from '../core/text-tool.js';
import {
  NUMBER_10000,
  NUMBER_80,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
} from '../core/schema-builder.js';
import { optionalStringArray } from '../core/schema-fields.js';
import type { Ro } from '../core/readonly.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    paths: optionalStringArray('Files to wrap. Omit to read stdin.'),
    spaces: schemaOptional(schemaBoolean({ description: 'Break at spaces when possible (`-s`).' })),
    width: schemaOptional(
      schemaInteger(
        {
          description: 'Maximum line width. Default: 80 (`-w`).',
          maximum: NUMBER_10000,
          minimum: ONE,
        },
      ),
    ),
  },
  { additionalProperties: false },
);
export const wrap = function wrap(text: string, width: number, spaces: boolean): string[] {
  if (text.length === ZERO) {
    return [''];
  }
  const chunks: string[] = [];
  let rest: string = text;
  while (rest.length > width) {
    let cut: number = width;
    if (spaces) {
      const space: number = rest.lastIndexOf(' ', width);
      if (space > ZERO) {
        cut = space + ONE;
      }
    }
    chunks.push(rest.slice(ZERO, cut));
    rest = rest.slice(cut);
    if (spaces) {
      rest = rest.replace(/^ +/u, '');
    }
  }
  chunks.push(rest);
  return chunks;
};
const runFold = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const { stream } = await readInputLines(ctx, { input, io });
  const width: number = input.width ?? NUMBER_80;
  const rows: string[] = await mapLines(stream, (line): readonly string[] => wrap(
    line.text,
    width,
    input.spaces ?? false,
  ).map((chunk: string): string => `${chunk}\n`));
  return joinedResult(rows);
};
export const foldTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'fold',
  'Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).',
  [inputSchema, runFold],
);
