import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { FsError, fromErrno } from "../core/errors.js";
import {
  openOutput,
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
  writeFully,
} from "../core/safe-output.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ input: TOptional<TString>; output: TOptional<TString>; blockSize: TOptional<TInteger>; count: TOptional<TInteger>; skip: TOptional<TInteger>; seek: TOptional<TInteger>; status: TOptional<TBoolean>; }> = Type.Object(
  {
    input: Type.Optional(Type.String({ description: "Input file. Omit to read stdin (`if=`)." })),
    output: Type.Optional(Type.String({ description: "Output file. Omit to write stdout (`of=`)." })),
    blockSize: Type.Optional(Type.Integer({
      minimum: 1,
      maximum: 16_777_216,
      description: "Block size in bytes (`bs=`). Default: 512.",
    })),
    count: Type.Optional(Type.Integer({ minimum: 1, description: "Copy at most this many blocks (`count=`)." })),
    skip: Type.Optional(Type.Integer({ minimum: 0, description: "Skip this many input blocks (`skip=`)." })),
    seek: Type.Optional(Type.Integer({ minimum: 0, description: "Seek this many output blocks (`seek=`)." })),
    status: Type.Optional(Type.Boolean({ description: "Print a transfer summary (`status=progress`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface CopyBudget {
  skipBytes: number;
  seekBytes: number;
  maxBytes: number;
}

interface CopyResult {
  chunks: Buffer[];
  copied: number;
}

interface DdPaths {
  inputPath: string | undefined;
  outputPath: string | undefined;
}

export const ddTool: ToolSpec<Input> = {
  name: "dd",
  description:
    "Copy bytes with block size, count, skip and seek (`bs=`, `count=`, `skip=`, `seek=`, `status=`).",
  schema: Schema,
  pipeable: "source",
  mutates: true,
  async run(ctx: RunContext, input: { input?: string; output?: string; status?: boolean; blockSize?: number; count?: number; skip?: number; seek?: number; }, io: IO) : Promise<ToolResult> {
    const block: number = input.blockSize ?? 512;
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

    await emitOutput(
      outputPath,
      budget.seekBytes,
      data,
      chunks,
      ctx.signal,
    );

    const records: number = Math.ceil(copied / block);
    if (input.status === true) {
      return textResult(
        `${String(records)}+0 records in\n${String(records)}+0 records out\n${String(copied)} bytes copied\n`,
        {
          bytes: copied,
          records,
          blockSize: block,
        },
      );
    }
    return {
      stdout: outputStdout(outputPath, chunks),
      exitCode: 0,
      metadata: {
        bytes: copied,
        records,
        blockSize: block,
      },
    };
  },
};

/**
 * @param {RunContext} ctx
 * @param {{ input?: string; output?: string }} options
 * @returns {Promise<DdPaths>}
 */
async function resolveDdPaths(
  ctx: RunContext,
  options: { input?: string; output?: string },
): Promise<DdPaths> {
  const inputPath: string | undefined = options.input === undefined
    ? undefined
    : await resolveDdInput(ctx, options.input);
  const outputPath: string | undefined = options.output === undefined
    ? undefined
    : await resolveDdOutput(ctx, options.output);
  return { inputPath, outputPath };
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @returns {Promise<string>}
 */
async function resolveDdInput(ctx: RunContext, requested: string): Promise<string> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
  return target.full;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @returns {Promise<string>}
 */
async function resolveDdOutput(ctx: RunContext, requested: string): Promise<string> {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, requested);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
  return target.full;
}

/**
 * @param {string | undefined} inputPath
 * @param {IO} io
 * @param {number} block
 * @returns {AsyncIterable<Buffer>}
 */
function ddSource(
  inputPath: string | undefined,
  io: IO,
  block: number,
): AsyncIterable<Buffer> {
  const source: AsyncIterable<Buffer> | undefined = inputPath === undefined ? io.stdin : fileChunks(inputPath, block);
  if (source === undefined) throw new FsError("no input file and no stdin.", "invalid");
  return source;
}

/**
 * @param {number | undefined} skip
 * @param {number | undefined} seek
 * @param {number | undefined} count
 * @param {number} block
 * @returns {CopyBudget}
 */
function copyBudget(
  skip: number | undefined,
  seek: number | undefined,
  count: number | undefined,
  block: number,
): CopyBudget {
  return {
    skipBytes: (skip ?? 0) * block,
    seekBytes: (seek ?? 0) * block,
    maxBytes: count === undefined ? Number.POSITIVE_INFINITY : count * block,
  };
}

/**
 * @param {AsyncIterable<Buffer>} source
 * @param {CopyBudget} budget
 * @param {AbortSignal} signal
 * @returns {Promise<CopyResult>}
 */
async function copyBlocks(
  source: AsyncIterable<Buffer>,
  budget: CopyBudget,
  signal: AbortSignal,
): Promise<CopyResult> {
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
    if (data.length === 0) continue;
    const room: number = budget.maxBytes - copied;
    if (data.length > room) data = data.subarray(0, room);
    chunks.push(data);
    copied += data.length;
    if (copied >= budget.maxBytes) break;
  }
  return { chunks, copied };
}

/**
 * @param {string | undefined} outputPath
 * @param {number} seekBytes
 * @param {Buffer<ArrayBuffer>} data
 * @param {Buffer[]} chunks
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function emitOutput(
  outputPath: string | undefined,
  seekBytes: number,
  data: Buffer<ArrayBuffer>,
  chunks: Buffer[],
  signal: AbortSignal,
): Promise<void> {
  if (outputPath !== undefined) {
    await writeDdOutput(
      outputPath,
      data,
      seekBytes,
      signal,
    );
    return;
  }
  if (seekBytes > 0) chunks.unshift(Buffer.alloc(seekBytes));
}

/**
 * @param {string} outputPath
 * @param {Buffer<ArrayBuffer>} data
 * @param {number} seekBytes
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function writeDdOutput(
  outputPath: string,
  data: Buffer<ArrayBuffer>,
  seekBytes: number,
  signal: AbortSignal,
): Promise<void> {
  throwIfAborted(signal);
  let handle: Awaited<ReturnType<typeof openOutput>> | undefined;
  try {
    handle = await openOutput(outputPath);
    if (data.length > 0) await writeFully(
      handle,
      data,
      seekBytes,
      signal,
    );
  } finally {
    await handle?.close();
  }
}

/**
 * @param {string | undefined} outputPath
 * @param {Buffer[]} chunks
 * @returns {Buffer<ArrayBuffer>}
 */
function outputStdout(outputPath: string | undefined, chunks: Buffer[]): Buffer<ArrayBuffer> {
  return outputPath === undefined ? Buffer.concat(chunks) : Buffer.alloc(0);
}

/**
 * @param {string} full
 * @param {number} block
 * @returns {AsyncGenerator<Buffer>}
 */
async function* fileChunks(full: string, block: number): AsyncGenerator<Buffer> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(full, "r");
    let position: number = 0;
    for (;;) {
      const buffer: Buffer<ArrayBuffer> = Buffer.alloc(block);
      const { bytesRead }: fs.FileReadResult<Buffer<ArrayBuffer>> = await handle.read(
        buffer,
        0,
        block,
        position,
      );
      if (bytesRead === 0) break;
      position += bytesRead;
      yield buffer.subarray(0, bytesRead);
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  } finally {
    await handle?.close();
  }
}
