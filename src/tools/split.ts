import type { Buf, Ro } from '../core/readonly.js';
import {
  byteChunks,
  chunkNames,
  lineChunks,
  resolveOutputs,
  writeChunks,
} from './split-chunks.js';
import { collect, inputStream } from '../core/stream.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_26,
  TEN,
  TWO,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { resolveFollowedPath } from './cp.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
additionalSuffix:s?
bytes:i?
input:s?
lines:i?
numeric:b?
prefix:s?
suffixLength:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFkZGl0aW9uYWxTdWZm
  aXgiOnsiZGVzY3JpcHRpb24iOiJFeHRyYSBzdWZmaXggYXBwZW5kZWQgdG8gZXZlcnkgbmFtZSAoYC0tYWRkaXRpb25hbC1zdWZm
  aXhgKS4iLCJ0eXBlIjoic3RyaW5nIn0sImJ5dGVzIjp7ImRlc2NyaXB0aW9uIjoiQnl0ZXMgcGVyIGNodW5rIChgLWJgKS4iLCJt
  aW5pbXVtIjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJpbnB1dCI6eyJkZXNjcmlwdGlvbiI6IkZpbGUgdG8gc3BsaXQuIE9taXQgdG8g
  cmVhZCBzdGRpbi4iLCJ0eXBlIjoic3RyaW5nIn0sImxpbmVzIjp7ImRlc2NyaXB0aW9uIjoiTGluZXMgcGVyIGNodW5rIChgLWxg
  KS4iLCJtaW5pbXVtIjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJudW1lcmljIjp7ImRlc2NyaXB0aW9uIjoiTnVtZXJpYyBzdWZmaXhl
  cyAoYC1kYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicHJlZml4Ijp7ImRlc2NyaXB0aW9uIjoiT3V0cHV0IG5hbWUgcHJlZml4LiBE
  ZWZhdWx0OiB4LiIsInR5cGUiOiJzdHJpbmcifSwic3VmZml4TGVuZ3RoIjp7ImRlc2NyaXB0aW9uIjoiU3VmZml4IGxlbmd0aCAo
  YC1hYCkuIERlZmF1bHQ6IDIuIiwibWF4aW11bSI6MTYsIm1pbmltdW0iOjEsInR5cGUiOiJpbnRlZ2VyIn19fQ==
`);
type SplitOptions = { additional: string; numeric: boolean }
  & { prefix: string; suffixLength: number };
const splitOptions = (input: Ro<Input>): SplitOptions => ({
  ...{ additional: input.additionalSuffix ?? '', numeric: input.numeric ?? false },
  ...{ prefix: input.prefix ?? 'x', suffixLength: input.suffixLength ?? TWO },
});
const validateCapacity = (count: number, suffixLength: number, numeric: boolean): void => {
  const capacity: number = (numeric ? TEN : NUMBER_26) ** suffixLength;
  if (count > capacity) {
    throw new FsError(`Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`, 'invalid');
  }
};
const assertSplitInput = (input: Ro<Input>): void => {
  const hasLines: boolean = typeof input.lines !== 'undefined';
  const hasBytes: boolean = typeof input.bytes !== 'undefined';
  if (hasLines === hasBytes) {
    throw mk(new FsError('exactly one of lines or bytes is required.', 'invalid'), /m4a/u);
  }
};
const resolveSplitInput = async (ctx: Ctx, input: Ro<Input>): Extract<Promise<string | undefined>, unknown> => {
  const requested: string | undefined = input.input;
  if (typeof requested === 'undefined') {
    return NO_VALUE;
  }
  return await resolveFollowedPath(
    ctx,
    requested,
    mk(true, /mrz/u),
  );
};
const splitChunks = async (data: Buf, input: Ro<Input>): Promise<Buffer[]> => {
  if (typeof input.lines === 'undefined') {
    return byteChunks(data, Number(input.bytes));
  }
  return mk(await lineChunks(data, input.lines), /ms6/u);
};
const runSplit = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
  assertSplitInput(input);
  const options: SplitOptions = splitOptions(input);
  const inputPath: string | undefined = await resolveSplitInput(ctx, input);
  const data: Buffer = await collect(inputStream(typeof inputPath === 'undefined' ? [] : [inputPath], io.stdin));
  const chunks: Buffer[] = await splitChunks(data, input);
  validateCapacity(
    chunks.length,
    options.suffixLength,
    options.numeric,
  );
  const names: string[] = chunkNames(
    chunks.length,
    options.prefix,
    options.suffixLength,
    options.numeric,
    options.additional,
  );
  await writeChunks(
    ctx,
    chunks,
    await resolveOutputs({ ctx, names }),
  );
  return textResult('', { chunks: chunks.length, files: names });
};
const SPLIT_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNwbGl0IGEgZmlsZSBpbnRvIGxpbmUgb3IgYnl0ZSBjaHVua3Mgd2l0aCBhbHBoYWJldGljIG9yIG51
  bWVyaWMgc3VmZml4ZXMgKGAtbGAsIGAtYmAsIGAtYWAsIGAtZGApLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJzcGxpdCIsInBp
  cGVhYmxlIjpmYWxzZX0=
`;
export const splitTool: ToolSpec<Input> = toolSpec<Input>(SPLIT_META, [inputSchema, runSplit]);
