import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from "../core/safe-output.js";
import { collect, inputStream, lines, singleChunk } from "../core/stream.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ input: TOptional<TString>; prefix: TOptional<TString>; lines: TOptional<TInteger>; bytes: TOptional<TInteger>; suffixLength: TOptional<TInteger>; numeric: TOptional<TBoolean>; additionalSuffix: TOptional<TString>; }> = Type.Object(
  {
    input: Type.Optional(Type.String({ description: "File to split. Omit to read stdin." })),
    prefix: Type.Optional(Type.String({ description: "Output name prefix. Default: x." })),
    lines: Type.Optional(Type.Integer({ minimum: 1, description: "Lines per chunk (`-l`)." })),
    bytes: Type.Optional(Type.Integer({ minimum: 1, description: "Bytes per chunk (`-b`)." })),
    suffixLength: Type.Optional(Type.Integer({
      minimum: 1,
      maximum: 16,
      description: "Suffix length (`-a`). Default: 2.",
    })),
    numeric: Type.Optional(Type.Boolean({ description: "Numeric suffixes (`-d`)." })),
    additionalSuffix: Type.Optional(Type.String({ description: "Extra suffix appended to every name (`--additional-suffix`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const splitTool: ToolSpec<Input> = {
  name: "split",
  description:
    "Split a file into line or byte chunks with alphabetic or numeric suffixes (`-l`, `-b`, `-a`, `-d`).",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { input?: string; lines?: number; bytes?: number; numeric?: boolean; prefix?: string; suffixLength?: number; additionalSuffix?: string; }, io: IO) : Promise<ToolResult> {
    if ((input.lines === undefined) === (input.bytes === undefined)) {
      throw new FsError("exactly one of lines or bytes is required.", "invalid");
    }
    const options: SplitOptions = splitOptions(input);
    const data: Buffer = await readSource(
      ctx,
      input.input,
      io,
    );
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
    const targets: ResolvedTarget[] = await resolveOutputs(ctx, names);
    await writeChunks(
      ctx,
      chunks,
      targets,
    );
    return textResult("", { files: names, chunks: chunks.length });
  },
};

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @returns {Promise<string>}
 */
async function resolveInput(ctx: RunContext, requested: string): Promise<string> {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
  return target.full;
}

interface SplitOptions {
  prefix: string;
  suffixLength: number;
  additional: string;
  numeric: boolean;
}

/**
 * @param {Input} input
 * @returns {SplitOptions}
 */
function splitOptions(input: Input): SplitOptions {
  return {
    prefix: input.prefix ?? "x",
    suffixLength: input.suffixLength ?? 2,
    additional: input.additionalSuffix ?? "",
    numeric: input.numeric === true,
  };
}

/**
 * @param {RunContext} ctx
 * @param {string | undefined} requested
 * @param {IO} io
 * @returns {Promise<Buffer>}
 */
async function readSource(ctx: RunContext, requested: string | undefined, io: IO): Promise<Buffer> {
  const inputPath: string | undefined = requested === undefined ? undefined : await resolveInput(ctx, requested);
  return collect(inputStream(inputPath === undefined ? [] : [inputPath], io.stdin));
}

/**
 * @param {Buffer} data
 * @param {Input} input
 * @returns {Promise<Buffer[]>}
 */
async function splitChunks(data: Buffer, input: Input): Promise<Buffer[]> {
  if (input.lines !== undefined) return await lineChunks(data, input.lines);
  return byteChunks(data, Number(input.bytes));
}

/**
 * @param {number} count
 * @param {number} suffixLength
 * @param {boolean} numeric
 */
function validateCapacity(count: number, suffixLength: number, numeric: boolean): void {
  const capacity: number = (numeric ? 10 : 26) ** suffixLength;
  if (count > capacity) {
    throw new FsError(
      `Suffix length ${String(suffixLength)} cannot name ${String(count)} chunks.`,
      "invalid",
    );
  }
}

/**
 * @param {number} count
 * @param {string} prefix
 * @param {number} length
 * @param {boolean} numeric
 * @param {string} additional
 * @returns {string[]}
 */
function chunkNames(count: number, prefix: string, length: number, numeric: boolean, additional: string): string[] {
  const names: string[] = [];
  for (let index: number = 0; index < count; index++) {
    names.push(`${prefix}${suffix(
      index,
      length,
      numeric,
    )}${additional}`);
  }
  return names;
}

/**
 * @param {RunContext} ctx
 * @param {string[]} names
 * @returns {Promise<ResolvedTarget[]>}
 */
async function resolveOutputs(ctx: RunContext, names: string[]): Promise<ResolvedTarget[]> {
  const targets: ResolvedTarget[] = [];
  for (const name of names) {
    targets.push(await resolveOutputTarget(ctx.sandbox, name));
  }
  await ctx.permission.assert(
    targets.map((target: ResolvedTarget) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: outputBoundary(target.full) })),
  );
  return targets;
}

/**
 * @param {RunContext} ctx
 * @param {Buffer[]} chunks
 * @param {ResolvedTarget[]} targets
 * @returns {Promise<void>}
 */
async function writeChunks(ctx: RunContext, chunks: Buffer[], targets: ResolvedTarget[]): Promise<void> {
  await mapLimit(
    chunks,
    ctx.concurrency,
    async (chunk: Buffer, index: number) : Promise<void> => {
      await writeOutput(
        (targets[index] as { full: string }).full,
        chunk,
        false,
        0o666,
        ctx.signal,
      );
    },
    ctx.signal,
  );
}

/**
 * @param {Buffer} data
 * @param {number} size
 * @returns {Buffer[]}
 */
function byteChunks(data: Buffer, size: number): Buffer[] {
  const chunks: Buffer[] = [];
  for (let offset: number = 0; offset < data.length; offset += size) chunks.push(data.subarray(offset, offset + size));
  return chunks.length === 0 ? [Buffer.alloc(0)] : chunks;
}

/**
 * @param {Buffer} data
 * @param {number} size
 * @returns {Promise<Buffer[]>}
 */
async function lineChunks(data: Buffer, size: number): Promise<Buffer[]> {
  const chunks: string[] = [];
  let current: string[] = [];
  const lineStream: AsyncIterable<{ text: string; newline: boolean; }> = lines(singleChunk(data));
  for await (const line of lineStream) {
    current.push(line.text + (line.newline ? "\n" : ""));
    if (current.length === size) {
      chunks.push(current.join(""));
      current = [];
    }
  }
  if (current.length > 0) chunks.push(current.join(""));
  if (chunks.length === 0) chunks.push("");
  return chunks.map((chunk: string) : Buffer<ArrayBuffer> => Buffer.from(chunk, "utf8"));
}

/**
 * @param {number} index
 * @param {number} length
 * @param {boolean} numeric
 * @returns {string}
 */
function suffix(index: number, length: number, numeric: boolean): string {
  if (numeric) return String(index).padStart(length, "0");
  let value: number = index;
  let text: string = "";
  for (let position: number = 0; position < length; position++) {
    text = String.fromCharCode(97 + (value % 26)) + text;
    value = Math.floor(value / 26);
  }
  return text;
}
