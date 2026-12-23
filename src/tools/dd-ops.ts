import {
  openOutput,
  throwIfAborted,
  writeFully,
} from '../core/safe-output.js';
import { resolveFollowedPath, resolveOutputPath } from './cp.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { FileReadResult } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { RunContext } from '../core/types.js';
import { syscall } from '../core/fsutil.js';
import { ZERO } from '../core/numbers.js';

export interface CopyBudget {
  maxBytes: number;
  seekBytes: number;
  skipBytes: number;
}

export interface CopyResult {
  chunks: Buffer[];
  copied: number;
}

export interface DdPaths {
  inputPath: string | undefined;
  outputPath: string | undefined;
}

/** @param ctx - @param options - @returns */
export const resolveDdPaths = async (
  ctx: DeepReadonly<RunContext>,
  options: DeepReadonly<{ input?: string; output?: string }>,
): Promise<DdPaths> => {
  const inputPath: string | undefined
    = typeof options.input === 'undefined'
      ? NO_VALUE
      : await resolveFollowedPath(
        ctx,
        options.input,
        true,
      );
  const outputPath: string | undefined
    = typeof options.output === 'undefined' ? NO_VALUE : await resolveOutputPath(ctx, options.output);
  return { inputPath, outputPath };
};

/** @param skip - @param seek - @param count - @param block - @returns */
export const copyBudget = (
  skip: number | undefined,
  seek: number | undefined,
  count: number | undefined,
  block: number,
): CopyBudget => ({
  maxBytes: typeof count === 'undefined' ? Number.POSITIVE_INFINITY : count * block,
  seekBytes: (seek ?? ZERO) * block,
  skipBytes: (skip ?? ZERO) * block,
});

/** @param source - @param budget - @param signal - @returns */
export const copyBlocks = async (
  source: DeepReadonly<AsyncIterable<Buffer>>,
  budget: DeepReadonly<CopyBudget>,
  signal: DeepReadonly<AbortSignal>,
): Promise<CopyResult> => {
  const chunks: Buffer[] = [];
  let skipped: number = 0;
  let copied: number = 0;
  for await (const chunk of source) {
    throwIfAborted(signal);
    let data: Buffer = chunk;
    if (skipped < budget.skipBytes) {
      const drop: number = Math.min(budget.skipBytes - skipped, data.length);
      skipped += drop;
      data = data.subarray(drop);
    }
    if (data.length === ZERO) {
      continue;
    }
    const room: number = budget.maxBytes - copied;
    if (data.length > room) {
      data = data.subarray(ZERO, room);
    }
    chunks.push(data);
    copied += data.length;
    if (copied >= budget.maxBytes) {
      break;
    }
  }
  return { chunks, copied };
};

/** @param outputPath - @param data - @param seekBytes - @param signal - @returns */
export const writeDdOutput = async (
  outputPath: string,
  data: DeepReadonly<Buffer<ArrayBuffer>>,
  seekBytes: number,
  signal: DeepReadonly<AbortSignal>,
): Promise<void> => {
  throwIfAborted(signal);
  let handle: Awaited<ReturnType<typeof openOutput>> | undefined;
  try {
    handle = await openOutput(outputPath);
    if (data.length > ZERO) {
      await writeFully(
        handle,
        data,
        seekBytes,
        signal,
      );
    }
  } finally {
    await handle?.close();
  }
};

/** @param outputPath - @param chunks - @returns */
export const outputStdout = (outputPath: string | undefined, chunks: DeepReadonly<Buffer[]>): Buffer<ArrayBuffer> => {
  if (typeof outputPath === 'undefined') {
    return Buffer.concat(chunks);
  }
  return Buffer.alloc(ZERO);
};

/**
 * Reads one block from a file handle.
 *
 * @param reader - Open file handle.
 * @param buffer - Destination buffer.
 * @param block - Block size.
 * @param position - File offset.
 * @returns Read result.
 */
const readChunk = async (
  reader: DeepReadonly<Awaited<ReturnType<typeof fs.open>>>,
  buffer: DeepReadonly<Buffer<ArrayBuffer>>,
  block: number,
  position: number,
): Promise<FileReadResult<Buffer<ArrayBuffer>>> =>
  await syscall(
    async (): Promise<FileReadResult<Buffer<ArrayBuffer>>> => await reader.read(
      buffer,
      ZERO,
      block,
      position,
    ),
  );

/**
 * Yields file blocks recursively until EOF.
 *
 * @param reader - Open file handle.
 * @param block - Block size.
 * @param position - Current file offset.
 * @returns Block chunks.
 */
const readChunks = async function *readChunks(
  reader: DeepReadonly<Awaited<ReturnType<typeof fs.open>>>,
  block: number,
  position: number,
): AsyncGenerator<Buffer> {
  const buffer: Buffer<ArrayBuffer> = Buffer.alloc(block);
  const result: FileReadResult<Buffer<ArrayBuffer>> = await readChunk(
    reader,
    buffer,
    block,
    position,
  );
  if (result.bytesRead === ZERO) {
    return;
  }
  yield buffer.subarray(ZERO, result.bytesRead);
  yield *readChunks(
    reader,
    block,
    position + result.bytesRead,
  );
};

/** @param full - @param block - @returns */
export const fileChunks = async function *fileChunks(full: string, block: number): AsyncGenerator<Buffer> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    const reader: Awaited<ReturnType<typeof fs.open>> = await syscall(
      async (): Promise<Awaited<ReturnType<typeof fs.open>>> => await fs.open(full, 'r'),
    );
    handle = reader;
    yield *readChunks(
      reader,
      block,
      ZERO,
    );
  } finally {
    await handle?.close();
  }
};
