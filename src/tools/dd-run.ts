import {
  copyBlocks,
  type CopyBudget,
  copyBudget,
  type CopyResult,
  type DdPaths,
  fileChunks,
  resolveDdPaths,
  writeDdOutput,
} from './dd-ops.js';
import type { Ctx, IO } from '../core/types.js';
import { NUMBER_512, ZERO } from '../core/numbers.js';
import { FsError } from '../core/errors.js';
import type { Ro } from '../core/readonly.js';

type DdInput = { readonly blockSize?: number; readonly count?: number }
  & { readonly input?: string; readonly output?: string }
  & { readonly seek?: number; readonly skip?: number };
interface CopyRequest {
  readonly input: DdInput;
  readonly io: IO;
}
type CopySetup = { readonly block: number; readonly budget: CopyBudget }
  & { readonly outputPath: string | undefined; readonly source: AsyncIterable<Buffer> };
export type DdRun = { readonly block: number; readonly budget: CopyBudget }
  & { readonly chunks: Buffer[]; readonly copied: number }
  & { readonly outputPath: string | undefined };
const ddSource = (inputPath: string | undefined, io: Ro<IO>, block: number): AsyncIterable<Buffer> => {
  const source: AsyncIterable<Buffer> | undefined
    = typeof inputPath === 'undefined' ? io.stdin : fileChunks(inputPath, block);
  if (typeof source === 'undefined') {
    throw new FsError('no input file and no stdin.', 'invalid');
  }
  return source;
};
const prepareCopy = async (ctx: Ctx, { input, io }: Ro<CopyRequest>): Promise<CopySetup> => {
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
  return { ...{ block, budget }, ...{ outputPath, source } };
};
export const runDd = async (ctx: Ctx, input: Ro<DdInput>, io: Ro<IO>): Promise<DdRun> => {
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
    ...{ block: setup.block, budget: setup.budget },
    ...{ chunks, copied },
    ...{ outputPath: setup.outputPath },
  };
};
