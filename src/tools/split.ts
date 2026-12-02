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
import {
  closedObject,
  intField,
  mutationTool,
  resolveFollowedPath,
  stringField,
} from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ input: TOptional<TString>; prefix: TOptional<TString>; lines: TOptional<TInteger>; bytes: TOptional<TInteger>; suffixLength: TOptional<TInteger>; numeric: TOptional<TBoolean>; additionalSuffix: TOptional<TString>; }> = closedObject({
  input: stringField("File to split. Omit to read stdin."),
  prefix: stringField("Output name prefix. Default: x."),
  lines: intField("Lines per chunk (`-l`).", 1),
  bytes: intField("Bytes per chunk (`-b`).", 1),
  suffixLength: intField("Suffix length (`-a`). Default: 2.", 1, 16),
  numeric: Type.Optional(Type.Boolean({ description: "Numeric suffixes (`-d`)." })),
  additionalSuffix: Type.Optional(
    Type.String({
      description: "Extra suffix appended to every name (`--additional-suffix`).",
    }),
  ),
});

/** Chunk naming options after defaults are applied. */
interface SplitOptions {
  prefix: string;
  suffixLength: number;
  numeric: boolean;
  additional: string;
}

export const splitTool: ToolSpec<Input> = mutationTool("split", "Split a file into line or byte chunks with alphabetic or numeric suffixes (`-l`, `-b`, `-a`, `-d`).", Schema, async (ctx: RunContext, input: Input, io: IO) : Promise<ToolResult> => {
  if ((input.lines === undefined) === (input.bytes === undefined)) {
    throw new FsError("exactly one of lines or bytes is required.", "invalid");
  }
  const options: SplitOptions = splitOptions(input);
  const inputPath: string | undefined = input.input === undefined ? undefined : await resolveFollowedPath(ctx, input.input, true);
  const data: Buffer = await collect(inputStream(inputPath === undefined ? [] : [inputPath], io.stdin));
  const chunks: Buffer[] = input.lines === undefined ? byteChunks(data, Number(input.bytes)) : await lineChunks(data, input.lines);
  validateCapacity(chunks.length, options.suffixLength, options.numeric);

  const names: string[] = chunkNames(
    chunks.length,
    options.prefix,
    options.suffixLength,
    options.numeric,
    options.additional,
  );
  await writeChunks(ctx, chunks, await resolveOutputs({ ctx, names }));
  return textResult("", { files: names, chunks: chunks.length });
});

/**
 * Applies defaults to the split naming options.
 *
 * @param input - Validated split input.
 * @returns Naming options with every default filled in.
 */
function splitOptions(input: Input): SplitOptions {
  return {
    prefix: input.prefix ?? "x",
    suffixLength: input.suffixLength ?? 2,
    numeric: input.numeric === true,
    additional: input.additionalSuffix ?? "",
  };
}

/**
 * Rejects a chunk count that a suffix length cannot name.
 *
 * @param count - Number of chunks.
 * @param suffixLength - Suffix width.
 * @param numeric - Whether suffixes are numeric.
 * @returns Resolves when the count fits.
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
 * Builds one output name per chunk.
 *
 * @param count - Number of chunks.
 * @param prefix - Output name prefix.
 * @param length - Suffix width.
 * @param numeric - Whether suffixes are numeric.
 * @param additional - Extra suffix for every name.
 * @returns Output names in chunk order.
 */
function chunkNames(count: number, prefix: string, length: number, numeric: boolean, additional: string): string[] {
  const names: string[] = [];
  for (let index: number = 0; index < count; index++) names.push(`${prefix}${suffix(index, length, numeric)}${additional}`);
  return names;
}

/**
 * Resolves output names in order and gates every containing directory.
 *
 * @param request - Run context and requested output names.
 * @returns Resolved targets in name order.
 */
async function resolveOutputs(request: { readonly ctx: RunContext; readonly names: string[] }): Promise<ResolvedTarget[]> {
  const { ctx, names } = request;
  const targets: ResolvedTarget[] = [];
  for (const name of names) {
    const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, name);
    targets.push(target);
  }
  await ctx.permission.assert(targets.map((target: ResolvedTarget) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: outputBoundary(target.full) })));
  return targets;
}

/**
 * Writes each chunk to its resolved target.
 *
 * @param ctx - Run context.
 * @param chunks - Chunk bodies.
 * @param targets - Resolved output targets.
 * @returns Resolves once every chunk is written.
 */
async function writeChunks(ctx: RunContext, chunks: Buffer[], targets: ResolvedTarget[]): Promise<void> {
  await mapLimit(
    chunks,
    ctx.concurrency,
    async (chunk: Buffer, index: number) : Promise<void> => {
      await writeOutput((targets[index] as { full: string }).full, chunk, false, 0o666, ctx.signal);
    },
    ctx.signal,
  );
}

/**
 * Splits a buffer into fixed-size byte chunks.
 *
 * @param data - Collected source bytes.
 * @param size - Bytes per chunk.
 * @returns Chunks in order, with one empty chunk for empty input.
 */
function byteChunks(data: Buffer, size: number): Buffer[] {
  const chunks: Buffer[] = [];
  for (let offset: number = 0; offset < data.length; offset += size) chunks.push(data.subarray(offset, offset + size));
  return chunks.length === 0 ? [Buffer.alloc(0)] : chunks;
}

/**
 * Groups line records into fixed-size chunks.
 *
 * @param data - Collected source bytes.
 * @param size - Lines per chunk.
 * @returns Chunks in order, with one empty chunk for empty input.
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
 * Renders one alphabetic or numeric suffix.
 *
 * @param index - Chunk index.
 * @param length - Suffix width.
 * @param numeric - Whether the suffix is numeric.
 * @returns The rendered suffix.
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
