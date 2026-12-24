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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7InBhdGhzIjp7ImRlc2Ny
  aXB0aW9uIjoiRmlsZXMgdG8gcmVhZC4gT21pdCB0byByZWFkIHN0ZGluLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxl
  bmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fX19
`);
const REV_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlJldmVyc2UgdGhlIGNoYXJhY3RlcnMgb2YgZXZlcnkgbGluZSBmcm9tIGZpbGVzIG9yIHN0ZGluLiIs
  Im11dGF0ZXMiOmZhbHNlLCJuYW1lIjoicmV2IiwicGlwZWFibGUiOiJzb3VyY2UifQ==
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
