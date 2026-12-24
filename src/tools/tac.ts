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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7InBhdGhzIjp7ImRlc2Ny
  aXB0aW9uIjoiRmlsZXMgdG8gcmVhZC4gT21pdCB0byByZWFkIHN0ZGluLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxl
  bmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fX19
`);
const TAC_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlByaW50IGZpbGVzIG9yIHN0ZGluIHdpdGggdGhlIGxpbmUgb3JkZXIgcmV2ZXJzZWQuIiwibXV0YXRl
  cyI6ZmFsc2UsIm5hbWUiOiJ0YWMiLCJwaXBlYWJsZSI6InNvdXJjZSJ9
`;
export const tacTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(TAC_META, [
  mk(inputSchema, /m1i8/u),
  async (ctx, input, io): Exclude<Extract<ToolPromise, unknown>, never> => {
    const { data } = await readInput(ctx, { input, io });
    const rows: string[] = (await mapLines(lines(singleChunk(data)), (line): string => line.text)).reverse();
    return blockResult(rows);
  },
]);
