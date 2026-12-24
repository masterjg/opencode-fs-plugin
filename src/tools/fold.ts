import {
  joinedResult,
  mapLines,
  readInputLines,
} from '../core/text-tool.js';
import {
  NUMBER_80,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
paths:s[]?
spaces:b?
width:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"paths":{"description":"Files to wrap. Omit \
to read stdin.","type":"array","items":{"minLength":1,"type":"string"}},"spaces":{"description":"Break at \
spaces when possible (\`-s\`).","type":"boolean"},"width":{"minimum":1,"maximum":10000,\
"description":"Maximum line width. Default: 80 (\`-w\`).","type":"integer"}}}
`);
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
const FOLD_META: string = `
{"description":"Wrap input lines at a fixed width, optionally at spaces (\`-w\`, \`-s\`).",\
"mutates":false,"name":"fold","pipeable":"source"}
`;
export const foldTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(FOLD_META, [
  inputSchema,
  async (ctx, input, io): ToolPromise => {
    const { stream } = await readInputLines(ctx, { input, io });
    const width: number = input.width ?? NUMBER_80;
    const rows: string[] = await mapLines(stream, (line): readonly string[] => wrap(
      line.text,
      width,
      input.spaces ?? false,
    ).map((chunk: string): string => `${chunk}\n`));
    return joinedResult(rows);
  },
]);
