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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7InBhdGhzIjp7ImRlc2Ny
  aXB0aW9uIjoiRmlsZXMgdG8gd3JhcC4gT21pdCB0byByZWFkIHN0ZGluLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxl
  bmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwic3BhY2VzIjp7ImRlc2NyaXB0aW9uIjoiQnJlYWsgYXQgc3BhY2VzIHdoZW4gcG9z
  c2libGUgKGAtc2ApLiIsInR5cGUiOiJib29sZWFuIn0sIndpZHRoIjp7Im1pbmltdW0iOjEsIm1heGltdW0iOjEwMDAwLCJkZXNj
  cmlwdGlvbiI6Ik1heGltdW0gbGluZSB3aWR0aC4gRGVmYXVsdDogODAgKGAtd2ApLiIsInR5cGUiOiJpbnRlZ2VyIn19fQ==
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
  eyJkZXNjcmlwdGlvbiI6IldyYXAgaW5wdXQgbGluZXMgYXQgYSBmaXhlZCB3aWR0aCwgb3B0aW9uYWxseSBhdCBzcGFjZXMgKGAt
  d2AsIGAtc2ApLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoiZm9sZCIsInBpcGVhYmxlIjoic291cmNlIn0=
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
