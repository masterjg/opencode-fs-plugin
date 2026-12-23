import {
  copyBlocks,
  copyBudget,
  type CopyBudget,
  type CopyResult,
  type DdPaths,
  fileChunks,
  resolveDdPaths,
  writeDdOutput,
} from './dd-ops.js';
import type { IO, RunContext } from '../core/types.js';
import { NUMBER_512, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';

interface DdInput {
  readonly blockSize?: number;
  readonly count?: number;
  readonly input?: string;
  readonly output?: string;
  readonly seek?: number;
  readonly skip?: number;
}

interface CopyRequest {
  readonly input: DdInput;
  readonly io: IO;
}

interface CopySetup {
  readonly block: number;
  readonly budget: CopyBudget;
  readonly outputPath: string | undefined;
  readonly source: AsyncIterable<Buffer>;
}

export interface DdRun {
  readonly block: number;
  readonly budget: CopyBudget;
  readonly chunks: Buffer[];
  readonly copied: number;
  readonly outputPath: string | undefined;
}

/** @param inputPath - @param io - @param block - @returns */
const ddSource = (inputPath: string | undefined, io: DeepReadonly<IO>, block: number): AsyncIterable<Buffer> => {
  const source: AsyncIterable<Buffer> | undefined
    = typeof inputPath === 'undefined' ? io.stdin : fileChunks(inputPath, block);
  if (typeof source === 'undefined') {
    throw new FsError('no input file and no stdin.', 'invalid');
  }
  return source;
};

/**
 * Prepares the dd source and copy budget.
 *
 * @param ctx - Run context.
 * @param request - Validated dd input and streams.
 * @returns Prepared copy setup.
 */
const prepareCopy = async (
  ctx: DeepReadonly<RunContext>,
  { input, io }: DeepReadonly<CopyRequest>,
): Promise<CopySetup> => {
  const block: number = input.blockSize ?? NUMBER_512;
  const { inputPath, outputPath }: DdPaths = await resolveDdPaths(ctx, input);
  const source: AsyncIterable<Buffer> = ddSource(
    inputPath,
    io,
    block,
  );
  const budget: CopyBudget = copyBudget(
    input.skip,
    input.seek,
    input.count,
    block,
  );
  return {
    block,
    budget,
    outputPath,
    source,
  };
};

/**
 * Runs the copy/seek/write portion of dd.
 *
 * @param ctx - Run context.
 * @param input - Validated dd input.
 * @param io - Tool streams.
 * @returns Copy metadata and output chunks.
 */
export const runDd = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<DdInput>,
  io: DeepReadonly<IO>,
): Promise<DdRun> => {
  const setup: CopySetup = await prepareCopy(ctx, { input, io });
  const { chunks, copied }: CopyResult = await copyBlocks(
    setup.source,
    setup.budget,
    ctx.signal,
  );
  if (typeof setup.outputPath !== 'undefined') {
    await writeDdOutput(
      setup.outputPath,
      Buffer.concat(chunks),
      setup.budget.seekBytes,
      ctx.signal,
    );
  } else if (setup.budget.seekBytes > ZERO) {
    chunks.unshift(Buffer.alloc(setup.budget.seekBytes));
  }
  return {
    block: setup.block,
    budget: setup.budget,
    chunks,
    copied,
    outputPath: setup.outputPath,
  };
};
