import {
  joinedResult,
  mapLines,
  readInputLines,
} from '../core/text-tool.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { codePoints } from '../core/format.js';
import { decodeSchema } from '../core/json-schema.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"paths":{"description":"Files to read. Omit \
to read stdin.","type":"array","items":{"minLength":1,"type":"string"}}}}
`);
const REV_META: string = `
{"description":"Reverse the characters of every line from files or stdin.","mutates":false,"name":"rev",\
"pipeable":"source"}
`;
export const revTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(REV_META, [
  inputSchema,
  async (ctx, input, io): Exclude<Extract<ToolPromise, unknown>, never> => {
    const { stream } = await readInputLines(ctx, { input, io });
    const rows: string[] = await mapLines(
      stream,
      (line): string => codePoints(line.text).reverse()
        .join('') + (line.newline ? '\n' : ''),
    );
    return joinedResult(rows);
  },
]);
