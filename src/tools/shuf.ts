import * as crypto from 'node:crypto';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import { readInput } from '../core/text-tool.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
headCount:i?
paths:s[]?
zeroTerminated:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImhlYWRDb3VudCI6eyJt
  aW5pbXVtIjoxLCJkZXNjcmlwdGlvbiI6IlByaW50IG9ubHkgdGhpcyBtYW55IGxpbmVzIChgLW5gKS4iLCJ0eXBlIjoiaW50ZWdl
  ciJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IkZpbGVzIHRvIHNodWZmbGUuIE9taXQgdG8gcmVhZCBzdGRpbi4iLCJ0eXBlIjoi
  YXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInplcm9UZXJtaW5hdGVkIjp7ImRlc2NyaXB0
  aW9uIjoiTlVMLXNlcGFyYXRlZCByZWNvcmRzIChgLXpgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
const splitRecords = function splitRecords(text: string, delimiter: '\n' | '\0'): string[] {
  const rows: Exclude<Extract<string[], unknown>, never> = mk(text.split(delimiter), /m17z/u);
  if (rows.length !== ZERO && rows.at(NEGATIVE_ONE) === '') {
    rows.pop();
  }
  return mk(rows.slice(), /m61/u);
};
const shuffleRows = function shuffleRows(rows: Ro<string[]>): string[] {
  const shuffled: string[] = [...rows];
  for (let index: number = shuffled.length - ONE; index > ZERO; index -= ONE) {
    const swap: number = crypto.randomInt(index + ONE);
    const current: string = String(shuffled[index]);
    const other: string = String(shuffled[swap]);
    shuffled[index] = other;
    shuffled[swap] = current;
  }
  return shuffled;
};
const SHUF_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNodWZmbGUgbGluZXMgb3IgTlVMLXNlcGFyYXRlZCByZWNvcmRzIGZyb20gZmlsZXMgb3Igc3RkaW4g
  KGAtbmAsIGAtemApLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoic2h1ZiIsInBpcGVhYmxlIjoic291cmNlIn0=
`;
export const shufTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(SHUF_META, [
  inputSchema,
  async (ctx, input, io): Exclude<Extract<Exclude<Extract<ToolPromise, unknown>, never>, unknown>, never> => {
    const { data } = await readInput(ctx, { input, io });
    const delimiter: '\n' | '\0' = input.zeroTerminated ?? false ? '\0' : '\n';
    const rows: string[] = shuffleRows(splitRecords(data.toString('utf8'), delimiter));
    const result: string[] = typeof input.headCount === 'undefined' ? rows : rows.slice(ZERO, input.headCount);
    return textResult(result.length > ZERO ? `${result.join(delimiter)}${delimiter}` : '', { lines: result.length });
  },
]);
