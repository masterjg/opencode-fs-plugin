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
  lines,
  singleChunk,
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
  NUMBER_97,
  ONE,
  SIXTEEN,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import type {
  Static,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { arrayValue } from '../core/collection.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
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

/** Applies defaults to the split naming options. @param input - Validated split input. @returns Naming options with every default filled in. */
const splitOptions = (input: DeepReadonly<Input>): SplitOptions => ({
  additional: input.additionalSuffix ?? '',
  numeric: input.numeric ?? false,
  prefix: input.prefix ?? 'x',
  suffixLength: input.suffixLength ?? TWO,
});

/** Rejects a chunk count that a suffix length cannot name. @param count - Number of chunks. @param suffixLength - Suffix width. @param numeric - Whether suffixes are numeric. @returns Resolves when the count fits. */
const validateCapacity = (count: number, suffixLength: number, numeric: boolean): void => {
  const capacity: number = (numeric ? TEN : NUMBER_26) ** suffixLength;
  if (count > capacity) {
    throw new FsError(`Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`, 'invalid');
  }
};

/** Resolves output names in order and gates every containing directory. @param request - Run context and requested output names. @returns Resolved targets in name order. */
const resolveOutputs = async (
  request: DeepReadonly<{ readonly ctx: RunContext; readonly names: string[] }>,
): Promise<ResolvedTarget[]> => {
  const { ctx, names } = request;
  const targets: ResolvedTarget[] = [];
  await eachSequential(names, async (name): Promise<void> => {
    const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, name);
    targets.push(target);
  });
  await ctx.permission.assert(
    targets.map((target: DeepReadonly<ResolvedTarget>): { boundary: string; target: ResolvedTarget } => ({
      boundary: outputBoundary(target.full),
      target,
    })),
  );
  return targets;
};

/** Writes each chunk to its resolved target. @param ctx - Run context. @param chunks - Chunk bodies. @param targets - Resolved output targets. @returns Resolves once every chunk is written. */
const writeChunks = async (
  ctx: DeepReadonly<RunContext>,
  chunks: DeepReadonly<Buffer[]>,
  targets: DeepReadonly<ResolvedTarget[]>,
): Promise<void> => {
  await mapLimit(
    chunks,
    ctx.concurrency,
    async (chunk: DeepReadonly<Buffer>, index: number): Promise<void> => {
      const target: ResolvedTarget = arrayValue(
        targets,
        index,
        'Missing split output target.',
      );
      await writeOutput(
        target.full,
        chunk,
        { mode: OCTAL_666, signal: ctx.signal },
      );
    },
    ctx.signal,
  );
};

/** Splits a buffer into fixed-size byte chunks. @param data - Collected source bytes. @param size - Bytes per chunk. @returns Chunks in order, with one empty chunk for empty input. */
const byteChunks = (data: DeepReadonly<Buffer>, size: number): Buffer[] => {
  const chunks: Buffer[] = [];
  for (let offset: number = 0; offset < data.length; offset += size) {
    chunks.push(data.subarray(offset, offset + size));
  }
  return chunks.length === ZERO ? [Buffer.alloc(ZERO)] : chunks;
};

/** Groups line records into fixed-size chunks. @param data - Collected source bytes. @param size - Lines per chunk. @returns Chunks in order, with one empty chunk for empty input. */
const lineChunks = async (data: DeepReadonly<Buffer>, size: number): Promise<Buffer[]> => {
  const chunks: string[] = [];
  let current: string[] = [];
  const lineStream: AsyncIterable<{ newline: boolean; text: string }> = lines(singleChunk(data));
  for await (const line of lineStream) {
    current.push(line.text + (line.newline ? '\n' : ''));
    if (current.length === size) {
      chunks.push(current.join(''));
      current = [];
    }
  }
  if (current.length > ZERO) {
    chunks.push(current.join(''));
  }
  if (chunks.length === ZERO) {
    chunks.push('');
  }
  return chunks.map((chunk: string): Buffer<ArrayBuffer> => Buffer.from(chunk, 'utf8'));
};

/** Renders one alphabetic or numeric suffix. @param index - Chunk index. @param length - Suffix width. @param numeric - Whether the suffix is numeric. @returns The rendered suffix. */
const suffix = (index: number, length: number, numeric: boolean): string => {
  if (numeric) {
    return String(index).padStart(length, '0');
  }
  let value: number = index;
  let text: string = '';
  for (let position: number = 0; position < length; position += ONE) {
    text = String.fromCharCode(NUMBER_97 + (value % NUMBER_26)) + text;
    value = Math.floor(value / NUMBER_26);
  }
  return text;
};

/** Builds one output name per chunk. @param count - Number of chunks. @param prefix - Output name prefix. @param length - Suffix width. @param numeric - Whether suffixes are numeric. @param additional - Extra suffix for every name. @returns Output names in chunk order. */
const chunkNames = (count: number, prefix: string, length: number, numeric: boolean, additional: string): string[] => {
  const names: string[] = [];
  for (let index: number = 0; index < count; index += ONE) {
    names.push(`${prefix}${suffix(
      index,
      length,
      numeric,
    )}${additional}`);
  }
  return names;
};
export const splitTool: ToolSpec<Input> = mutationTool(
  'split',
  'Split a file into line or byte chunks with alphabetic or numeric suffixes (`-l`, `-b`, `-a`, `-d`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> => {
    if ((typeof input.lines === 'undefined') === (typeof input.bytes === 'undefined')) {
      throw new FsError('exactly one of lines or bytes is required.', 'invalid');
    }
    const options: SplitOptions = splitOptions(input);
    const inputPath: string | undefined
      = typeof input.input === 'undefined'
        ? NO_VALUE
        : await resolveFollowedPath(
          ctx,
          input.input,
          true,
        );
    const data: Buffer = await collect(inputStream(typeof inputPath === 'undefined' ? [] : [inputPath], io.stdin));
    const chunks: Buffer[]
      = typeof input.lines === 'undefined' ? byteChunks(data, Number(input.bytes)) : await lineChunks(data, input.lines);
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
  },
);
