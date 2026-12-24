import { type CommRows, mergeRows } from './comm-columns.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { resolveFollowedPath } from './cp.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { splitLines } from '../core/format.js';
import { syscall } from '../core/fsutil.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
left:s
outputDelimiter:s?
right:s
suppress1:b?
suppress2:b?
suppress3:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJsZWZ0IiwicmlnaHQiXSwi
  cHJvcGVydGllcyI6eyJsZWZ0Ijp7ImRlc2NyaXB0aW9uIjoiRmlyc3Qgc29ydGVkIGZpbGUuIiwibWluTGVuZ3RoIjoxLCJ0eXBl
  Ijoic3RyaW5nIn0sIm91dHB1dERlbGltaXRlciI6eyJkZXNjcmlwdGlvbiI6IkNvbHVtbiBzZXBhcmF0b3IuIERlZmF1bHQ6IHRh
  Yi4iLCJ0eXBlIjoic3RyaW5nIn0sInJpZ2h0Ijp7ImRlc2NyaXB0aW9uIjoiU2Vjb25kIHNvcnRlZCBmaWxlLiIsIm1pbkxlbmd0
  aCI6MSwidHlwZSI6InN0cmluZyJ9LCJzdXBwcmVzczEiOnsiZGVzY3JpcHRpb24iOiJTdXBwcmVzcyBjb2x1bW4gMSAoYC0xYCku
  IiwidHlwZSI6ImJvb2xlYW4ifSwic3VwcHJlc3MyIjp7ImRlc2NyaXB0aW9uIjoiU3VwcHJlc3MgY29sdW1uIDIgKGAtMmApLiIs
  InR5cGUiOiJib29sZWFuIn0sInN1cHByZXNzMyI6eyJkZXNjcmlwdGlvbiI6IlN1cHByZXNzIGNvbHVtbiAzIChgLTNgKS4iLCJ0
  eXBlIjoiYm9vbGVhbiJ9fX0=
`);
const readRows = async (ctx: Ctx, left: string, right: string): Promise<CommRows> => {
  const leftFull: string = await resolveFollowedPath(
    ctx,
    left,
    false,
  );
  const rightFull: string = await resolveFollowedPath(
    ctx,
    right,
    false,
  );
  const [leftRows, rightRows]: [string[], string[]] = await syscall(
    async (): Promise<[string[], string[]]> => await Promise.all([
      fs.readFile(leftFull, 'utf8').then((text: string): string[] => splitLines(text)),
      fs.readFile(rightFull, 'utf8').then((text: string): string[] => splitLines(text)),
    ]),
  );
  return { left: leftRows, right: rightRows };
};
const COMM_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvbXBhcmUgdHdvIHNvcnRlZCBmaWxlcyBjb2x1bW4gYnkgY29sdW1uIChgLTFgLCBgLTJgLCBgLTNg
  LCBgLS1vdXRwdXQtZGVsaW1pdGVyYCkuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJjb21tIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const commTool: ToolSpec<Input> = toolSpec<Input>(COMM_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const rows: CommRows = await readRows(
      mk(ctx, /mlh/u),
      input.left,
      mk(input.right, /mp7/u),
    );
    const output: string[] = mergeRows(rows, input);
    return textResult(output.length > ZERO ? `${output.join('\n')}\n` : '', { lines: output.length });
  },
]);
