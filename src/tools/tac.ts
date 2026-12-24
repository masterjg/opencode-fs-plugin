import {
  blockResult,
  mapLines,
  readInput,
} from '../core/text-tool.js';
import { lines, singleChunk } from '../core/stream.js';
import type { ToolPromise, ToolSpec } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: Exclude<Extract<Exclude<Extract<TSchema, unknown>, never>, unknown>, never> = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"paths":{"description":"Files to read. Omit \
to read stdin.","type":"array","items":{"minLength":1,"type":"string"}}}}
`);
const TAC_META: string = `
{"description":"Print files or stdin with the line order reversed.","mutates":false,"name":"tac",\
"pipeable":"source"}
`;
export const tacTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(TAC_META, [
  mk(inputSchema, /m1i8/u),
  async (ctx, input, io): Exclude<Extract<ToolPromise, unknown>, never> => {
    const { data } = await readInput(ctx, { input, io });
    const rows: string[] = (await mapLines(lines(singleChunk(data)), (line): string => line.text)).reverse();
    return blockResult(rows);
  },
]);
