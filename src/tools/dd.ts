import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { type DdRun, runDd } from './dd-run.js';
import { decodeSchema } from '../core/json-schema.js';
import { outputStdout } from './dd-ops.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
blockSize:i?
count:i?
input:s?
output:s?
seek:i?
skip:i?
status:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImJsb2NrU2l6ZSI6eyJk
  ZXNjcmlwdGlvbiI6IkJsb2NrIHNpemUgaW4gYnl0ZXMgKGBicz1gKS4gRGVmYXVsdDogNTEyLiIsIm1heGltdW0iOjE2Nzc3MjE2
  LCJtaW5pbXVtIjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJjb3VudCI6eyJkZXNjcmlwdGlvbiI6IkNvcHkgYXQgbW9zdCB0aGlzIG1h
  bnkgYmxvY2tzIChgY291bnQ9YCkuIiwibWluaW11bSI6MSwidHlwZSI6ImludGVnZXIifSwiaW5wdXQiOnsiZGVzY3JpcHRpb24i
  OiJJbnB1dCBmaWxlLiBPbWl0IHRvIHJlYWQgc3RkaW4gKGBpZj1gKS4iLCJ0eXBlIjoic3RyaW5nIn0sIm91dHB1dCI6eyJkZXNj
  cmlwdGlvbiI6Ik91dHB1dCBmaWxlLiBPbWl0IHRvIHdyaXRlIHN0ZG91dCAoYG9mPWApLiIsInR5cGUiOiJzdHJpbmcifSwic2Vl
  ayI6eyJkZXNjcmlwdGlvbiI6IlNlZWsgdGhpcyBtYW55IG91dHB1dCBibG9ja3MgKGBzZWVrPWApLiIsIm1pbmltdW0iOjAsInR5
  cGUiOiJpbnRlZ2VyIn0sInNraXAiOnsiZGVzY3JpcHRpb24iOiJTa2lwIHRoaXMgbWFueSBpbnB1dCBibG9ja3MgKGBza2lwPWAp
  LiIsIm1pbmltdW0iOjAsInR5cGUiOiJpbnRlZ2VyIn0sInN0YXR1cyI6eyJkZXNjcmlwdGlvbiI6IlByaW50IGEgdHJhbnNmZXIg
  c3VtbWFyeSAoYHN0YXR1cz1wcm9ncmVzc2ApLiIsInR5cGUiOiJib29sZWFuIn19fQ==
`);
const ddResult = (input: Ro<Input>, run: Ro<DdRun>): ToolResult => {
  const records: number = Math.ceil(run.copied / run.block);
  const metadata: {
    blockSize: number;
    bytes: number;
    records: number;
  } = { ...{ blockSize: run.block, bytes: run.copied }, ...{ records } };
  if (input.status ?? false) {
    return textResult(
      `${String(records)}+0 records in\n${String(records)}+0 records out\n${String(run.copied)} bytes copied\n`,
      metadata,
    );
  }
  return { ...{ exitCode: ZERO, metadata }, ...{ stdout: outputStdout(run.outputPath, run.chunks) } };
};
const DD_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvcHkgYnl0ZXMgd2l0aCBibG9jayBzaXplLCBjb3VudCwgc2tpcCBhbmQgc2VlayAoYGJzPWAsIGBj
  b3VudD1gLCBgc2tpcD1gLCBgc2Vlaz1gLCBgc3RhdHVzPWApLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJkZCIsInBpcGVhYmxl
  IjpmYWxzZX0=
`;
export const ddTool: ToolSpec<Input> = toolSpec<Input>(DD_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => ddResult(
    input,
    await runDd(
      ctx,
      input,
      io,
    ),
  ),
]);
