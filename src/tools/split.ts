import {
  byteChunks,
  chunkNames,
  lineChunks,
  resolveOutputs,
  writeChunks,
} from './split-chunks.js';
import {
  closedObject,
  intField,
  mutationTool,
  resolveFollowedPath,
  stringField,
} from './cp.js';
import {
  collect,
  inputStream,
} from '../core/stream.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_26,
  ONE,
  SIXTEEN,
  TEN,
  TWO,
} from '../core/numbers.js';
import type {
  Static,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  additionalSuffix: TOptional<TString>;
  bytes: TOptional<TInteger>;
  input: TOptional<TString>;
  lines: TOptional<TInteger>;
  numeric: TOptional<TBoolean>;
  prefix: TOptional<TString>;
  suffixLength: TOptional<TInteger>;
}> = closedObject({
  additionalSuffix: typebox.optional(
    typebox.string({
      description: 'Extra suffix appended to every name (`--additional-suffix`).',
    }),
  ),
  bytes: intField('Bytes per chunk (`-b`).', ONE),
  input: stringField('File to split. Omit to read stdin.'),
  lines: intField('Lines per chunk (`-l`).', ONE),
  numeric: typebox.optional(typebox.boolean({ description: 'Numeric suffixes (`-d`).' })),
  prefix: stringField('Output name prefix. Default: x.'),
  suffixLength: intField(
    'Suffix length (`-a`). Default: 2.',
    ONE,
    SIXTEEN,
  ),
});

/** Chunk naming options after defaults are applied. */
interface SplitOptions {
  additional: string;
  numeric: boolean;
  prefix: string;
  suffixLength: number;
}

/**
 * Applies defaults to the split naming options.
 *
 * @param input - Validated split input.
 * @returns Naming options with every default filled in.
 */
const splitOptions = (input: DeepReadonly<Input>): SplitOptions => ({
  additional: input.additionalSuffix ?? '',
  numeric: input.numeric ?? false,
  prefix: input.prefix ?? 'x',
  suffixLength: input.suffixLength ?? TWO,
});

/**
 * Rejects a chunk count that a suffix length cannot name.
 *
 * @param count - Number of chunks.
 * @param suffixLength - Suffix width.
 * @param numeric - Whether suffixes are numeric.
 * @returns Resolves when the count fits.
 */
const validateCapacity = (count: number, suffixLength: number, numeric: boolean): void => {
  const capacity: number = (numeric ? TEN : NUMBER_26) ** suffixLength;
  if (count > capacity) {
    throw new FsError(`Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`, 'invalid');
  }
};

const assertSplitInput = (input: DeepReadonly<Input>): void => {
  const hasLines: boolean = typeof input.lines !== 'undefined';
  const hasBytes: boolean = typeof input.bytes !== 'undefined';
  if (hasLines === hasBytes) {
    throw new FsError('exactly one of lines or bytes is required.', 'invalid');
  }
};

const resolveSplitInput = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<string | undefined> => {
  if (typeof input.input === 'undefined') {
    return NO_VALUE;
  }
  return await resolveFollowedPath(
    ctx,
    input.input,
    true,
  );
};

const splitChunks = async (data: DeepReadonly<Buffer>, input: DeepReadonly<Input>): Promise<Buffer[]> => {
  if (typeof input.lines === 'undefined') {
    return byteChunks(data, Number(input.bytes));
  }
  return await lineChunks(data, input.lines);
};

const runSplit = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
): Promise<ToolResult> => {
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
export const splitTool: ToolSpec<Input> = mutationTool(
  'split',
  'Split a file into line or byte chunks with alphabetic or numeric suffixes (`-l`, `-b`, `-a`, `-d`).',
  inputSchema,
  runSplit,
);
