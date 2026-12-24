import * as os from 'node:os';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
kernel:b?
machine:b?
nodename:b?
release:b?
version:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7Imtlcm5lbCI6eyJkZXNj
  cmlwdGlvbiI6IlByaW50IHRoZSBrZXJuZWwgbmFtZSAoYC1zYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwibWFjaGluZSI6eyJkZXNj
  cmlwdGlvbiI6IlByaW50IHRoZSBtYWNoaW5lIGhhcmR3YXJlIG5hbWUgKGAtbWApLiIsInR5cGUiOiJib29sZWFuIn0sIm5vZGVu
  YW1lIjp7ImRlc2NyaXB0aW9uIjoiUHJpbnQgdGhlIGhvc3RuYW1lIChgLW5gKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJyZWxlYXNl
  Ijp7ImRlc2NyaXB0aW9uIjoiUHJpbnQgdGhlIGtlcm5lbCByZWxlYXNlIChgLXJgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJ2ZXJz
  aW9uIjp7ImRlc2NyaXB0aW9uIjoiUHJpbnQgdGhlIGtlcm5lbCB2ZXJzaW9uIChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
interface UnameColumn {
  flag: keyof Input;
  read: () => string;
}
const COLUMNS: readonly UnameColumn[] = [
  { flag: 'kernel', read: os.type },
  { flag: 'nodename', read: os.hostname },
  { flag: 'release', read: os.release },
  { flag: 'version', read: os.version },
  { flag: 'machine', read: os.machine },
];
const values = (input: Ro<Input>, all: boolean): string[] => {
  const enabled: readonly UnameColumn[] = COLUMNS.filter(
    (column: Ro<UnameColumn>): boolean => all || (input[column.flag] ?? false),
  );
  return enabled.map((column: Ro<UnameColumn>): string => column.read());
};
const UNAME_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlByaW50IHN5c3RlbSBpbmZvcm1hdGlvbiAoYC1zYCwgYC1uYCwgYC1yYCwgYC12YCwgYC1tYCk7IGRl
  ZmF1bHQgaXMgYWxsIGZpZWxkcy4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InVuYW1lIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const unameTool: ToolSpec<Input> = toolSpec<Input>(UNAME_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    await ctx.permission.assertTrusted(['*']);
    const all: boolean = COLUMNS.every((column: Ro<UnameColumn>): boolean => !(input[column.flag] ?? false));
    return textResult(`${values(input, all).join(' ')}\n`, {});
  },
]);
