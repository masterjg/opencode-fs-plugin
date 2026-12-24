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
  ONE,
  SIXTEEN,
  TEN,
  TWO,
} from '../core/numbers.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { FsError } from '../core/errors.js';
import { mutatingTool } from '../core/tool-spec.js';
import { NO_VALUE } from '../core/absent.js';
import { resolveFollowedPath } from './cp.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    additionalSuffix: schemaOptional(
      schemaString({ description: 'Extra suffix appended to every name (`--additional-suffix`).' }),
    ),
    bytes: schemaOptional(schemaInteger({ description: 'Bytes per chunk (`-b`).', minimum: ONE })),
    input: schemaOptional(schemaString({ description: 'File to split. Omit to read stdin.' })),
    lines: schemaOptional(schemaInteger({ description: 'Lines per chunk (`-l`).', minimum: ONE })),
    numeric: schemaOptional(schemaBoolean({ description: 'Numeric suffixes (`-d`).' })),
    prefix: schemaOptional(schemaString({ description: 'Output name prefix. Default: x.' })),
    suffixLength: schemaOptional(
      schemaInteger(
        {
          description: 'Suffix length (`-a`). Default: 2.',
          maximum: SIXTEEN,
          minimum: ONE,
        },
      ),
    ),
  },
  { additionalProperties: false },
);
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
    throw new FsError('exactly one of lines or bytes is required.', 'invalid');
  }
};
const resolveSplitInput = async (ctx: Ctx, input: Ro<Input>): Promise<string | undefined> => {
  const requested: string | undefined = input.input;
  if (typeof requested === 'undefined') {
    return NO_VALUE;
  }
  return await resolveFollowedPath(
    ctx,
    requested,
    true,
  );
};
const splitChunks = async (data: Buf, input: Ro<Input>): Promise<Buffer[]> => {
  if (typeof input.lines === 'undefined') {
    return byteChunks(data, Number(input.bytes));
  }
  return await lineChunks(data, input.lines);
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
export const splitTool: ToolSpec<Input> = mutatingTool<Input>(
  'split',
  'Split a file into line or byte chunks with alphabetic or numeric suffixes (`-l`, `-b`, `-a`, '
  + '`-d`).',
  [inputSchema, runSplit],
);
