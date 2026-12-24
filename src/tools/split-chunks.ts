import type { Buf, Ro } from '../core/readonly.js';
import type { Ctx, RunContext } from '../core/types.js';
import { lines, singleChunk } from '../core/stream.js';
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
import { eachSequential } from '../core/sequential.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
export const resolveOutputs = async (
  request: Ro<{ readonly ctx: RunContext; readonly names: string[] }>,
): Promise<ResolvedTarget[]> => {
  const { ctx, names } = request;
  const targets: ResolvedTarget[] = [];
  await eachSequential(names, async (name): Promise<void> => {
    const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, name);
    targets.push(target);
  });
  await ctx.permission.assert(
    targets.map((target: Ro<ResolvedTarget>): Exclude<{ boundary: string; target: ResolvedTarget }, never> => ({
      boundary: outputBoundary(target.full),
      target,
    })),
  );
  return mk(targets, /m10t/u);
};
export const writeChunks = async (ctx: Ctx, chunks: Ro<Buffer[]>, targets: Ro<ResolvedTarget[]>): Promise<void> => {
  await mapLimit(
    chunks,
    ctx.concurrency,
    async (chunk: Buf, index: number): Exclude<Extract<Exclude<Promise<void>, never>, unknown>, never> => {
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
export const byteChunks = (data: Buf, size: number): Buffer[] => {
  const chunks: Buffer[] = [];
  let offset: number = ZERO;
  while (offset < data.length) {
    chunks.push(data.subarray(offset, offset + size));
    offset += size;
  }
  return chunks.length === ZERO ? [Buffer.alloc(ZERO)] : chunks;
};
export const lineChunks = async (data: Buf, size: number): Promise<Buffer[]> => {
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
