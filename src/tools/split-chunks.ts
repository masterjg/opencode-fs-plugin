import {
  lines,
  singleChunk,
} from '../core/stream.js';
import {
  NUMBER_26,
  NUMBER_97,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import { arrayValue } from '../core/collection.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { mapLimit } from '../core/parallel.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

/**
 * Resolves output names in order and gates every containing directory.
 *
 * @param request - Run context and requested output names.
 * @returns Resolved targets in name order.
 */
export const resolveOutputs = async (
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

/**
 * Writes each chunk to its resolved target.
 *
 * @param ctx - Run context.
 * @param chunks - Chunk bodies.
 * @param targets - Resolved output targets.
 * @returns Resolves once every chunk is written.
 */
export const writeChunks = async (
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

/**
 * Splits a buffer into fixed-size byte chunks.
 *
 * @param data - Collected source bytes.
 * @param size - Bytes per chunk.
 * @returns Chunks in order, with one empty chunk for empty input.
 */
export const byteChunks = (data: DeepReadonly<Buffer>, size: number): Buffer[] => {
  const chunks: Buffer[] = [];
  for (let offset: number = 0; offset < data.length; offset += size) {
    chunks.push(data.subarray(offset, offset + size));
  }
  return chunks.length === ZERO ? [Buffer.alloc(ZERO)] : chunks;
};

/**
 * Groups line records into fixed-size chunks.
 *
 * @param data - Collected source bytes.
 * @param size - Lines per chunk.
 * @returns Chunks in order, with one empty chunk for empty input.
 */
export const lineChunks = async (data: DeepReadonly<Buffer>, size: number): Promise<Buffer[]> => {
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

/**
 * Renders one alphabetic or numeric suffix.
 *
 * @param index - Chunk index.
 * @param length - Suffix width.
 * @param numeric - Whether the suffix is numeric.
 * @returns The rendered suffix.
 */
const suffix = (index: number, length: number, numeric: boolean): string => {
  if (numeric) {
    return String(index).padStart(length, '0');
  }
  let value: number = index;
  let text: string = '';
  for (let position: number = 0; position < length; position += ONE) {
    const offset: number = value % NUMBER_26;
    text = String.fromCharCode(NUMBER_97 + offset) + text;
    value = Math.floor(value / NUMBER_26);
  }
  return text;
};

/**
 * Builds one output name per chunk.
 *
 * @param count - Number of chunks.
 * @param prefix - Output name prefix.
 * @param length - Suffix width.
 * @param numeric - Whether suffixes are numeric.
 * @param additional - Extra suffix for every name.
 * @returns Output names in chunk order.
 */
export const chunkNames = (
  count: number,
  prefix: string,
  length: number,
  numeric: boolean,
  additional: string,
): string[] => {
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
