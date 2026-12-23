import {
  closedObject,
  flagField,
  intField,
  mutationTool,
  stringField,
} from './cp.js';
import {
  copyBlocks,
  type CopyBudget,
  copyBudget,
  type CopyResult,
  type DdPaths,
  fileChunks,
  outputStdout,
  resolveDdPaths,
  writeDdOutput,
} from './dd-ops.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_16777216,
  NUMBER_512,
  ONE,
  ZERO,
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

type Input = Static<typeof inputSchema>;

const inputSchema: TObject<{
  blockSize: TOptional<TInteger>;
  count: TOptional<TInteger>;
  input: TOptional<TString>;
  output: TOptional<TString>;
  seek: TOptional<TInteger>;
  skip: TOptional<TInteger>;
  status: TOptional<TBoolean>;
}> = closedObject({
  blockSize: intField(
    'Block size in bytes (`bs=`). Default: 512.',
    ONE,
    NUMBER_16777216,
  ),
  count: intField('Copy at most this many blocks (`count=`).', ONE),
  input: stringField('Input file. Omit to read stdin (`if=`).'),
  output: stringField('Output file. Omit to write stdout (`of=`).'),
  seek: intField('Seek this many output blocks (`seek=`).', ZERO),
  skip: intField('Skip this many input blocks (`skip=`).', ZERO),
  status: flagField('Print a transfer summary (`status=progress`).'),
});

/** @param inputPath - @param io - @param block - @returns */
const ddSource = (inputPath: string | undefined, io: DeepReadonly<IO>, block: number): AsyncIterable<Buffer> => {
  const source: AsyncIterable<Buffer> | undefined
    = typeof inputPath === 'undefined' ? io.stdin : fileChunks(inputPath, block);
  if (typeof source === 'undefined') {
    throw new FsError('no input file and no stdin.', 'invalid');
  }
  return source;
};

interface DdRun {
  readonly block: number;
  readonly budget: CopyBudget;
  readonly chunks: Buffer[];
  readonly copied: number;
  readonly outputPath: string | undefined;
}

/**
 * Runs the copy/seek/write portion of dd.
 *
 * @param ctx - Run context.
 * @param input - Validated dd input.
 * @param io - Tool streams.
 * @returns Copy metadata and output chunks.
 */
const runDd = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
): Promise<DdRun> => {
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
  const { chunks, copied }: CopyResult = await copyBlocks(
    source,
    budget,
    ctx.signal,
  );
  const data: Buffer<ArrayBuffer> = Buffer.concat(chunks);
  if (typeof outputPath !== 'undefined') {
    await writeDdOutput(
      outputPath,
      data,
      budget.seekBytes,
      ctx.signal,
    );
  } else if (budget.seekBytes > ZERO) {
    chunks.unshift(Buffer.alloc(budget.seekBytes));
  }
  return {
    block,
    budget,
    chunks,
    copied,
    outputPath,
  };
};

/**
 * Builds the dd tool result.
 *
 * @param input - Validated dd input.
 * @param run - Completed copy state.
 * @returns The tool result.
 */
const ddResult = (input: DeepReadonly<Input>, run: DeepReadonly<DdRun>): ToolResult => {
  const records: number = Math.ceil(run.copied / run.block);
  const metadata: {
    blockSize: number;
    bytes: number;
    records: number;
  } = {
    blockSize: run.block,
    bytes: run.copied,
    records,
  };
  if (input.status ?? false) {
    return textResult(
      `${String(records)}+0 records in\n${String(records)}+0 records out\n${String(run.copied)} bytes copied\n`,
      metadata,
    );
  }
  return {
    exitCode: ZERO,
    metadata,
    stdout: outputStdout(run.outputPath, run.chunks),
  };
};
export const ddTool: ToolSpec<Input> = mutationTool(
  'dd',
  'Copy bytes with block size, count, skip and seek (`bs=`, `count=`, `skip=`, `seek=`, `status=`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> =>
    ddResult(input, await runDd(
      ctx,
      input,
      io,
    )),
);
