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
{"additionalProperties":false,"type":"object","properties":{"additionalSuffix":{"description":"Extra \
suffix appended to every name (\`--additional-suffix\`).","type":"string"},"bytes":{"description":"Bytes \
per chunk (\`-b\`).","minimum":1,"type":"integer"},"input":{"description":"File to split. Omit to read \
stdin.","type":"string"},"lines":{"description":"Lines per chunk (\`-l\`).","minimum":1,"type":"integer"},\
"numeric":{"description":"Numeric suffixes (\`-d\`).","type":"boolean"},"prefix":{"description":"Output \
name prefix. Default: x.","type":"string"},"suffixLength":{"description":"Suffix length (\`-a\`). \
Default: 2.","maximum":16,"minimum":1,"type":"integer"}}}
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
{"description":"Split a file into line or byte chunks with alphabetic or numeric suffixes (\`-l\`, \`-b\`,\
 \`-a\`, \`-d\`).","mutates":true,"name":"split","pipeable":false}
`;
export const splitTool: ToolSpec<Input> = toolSpec<Input>(SPLIT_META, [inputSchema, runSplit]);
