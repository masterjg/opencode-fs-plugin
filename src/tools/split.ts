/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from "../core/safe-output.js";
import { collect, inputStream, lines } from "../core/stream.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ input: TOptional<TString>; prefix: TOptional<TString>; lines: TOptional<TInteger>; bytes: TOptional<TInteger>; suffixLength: TOptional<TInteger>; numeric: TOptional<TBoolean>; additionalSuffix: TOptional<TString>; }> = Type.Object(
  {
    input: Type.Optional(Type.String({ description: "File to split. Omit to read stdin." })),
    prefix: Type.Optional(Type.String({ description: "Output name prefix. Default: x." })),
    lines: Type.Optional(Type.Integer({ minimum: 1, description: "Lines per chunk (`-l`)." })),
    bytes: Type.Optional(Type.Integer({ minimum: 1, description: "Bytes per chunk (`-b`)." })),
    suffixLength: Type.Optional(Type.Integer({ minimum: 1, maximum: 16, description: "Suffix length (`-a`). Default: 2." })),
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
    const prefix: string = input.prefix ?? "x";
    const suffixLength: number = input.suffixLength ?? 2;
    const additional: string = input.additionalSuffix ?? "";
    let inputPath: string | undefined;
    if (input.input !== undefined) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(input.input);
      await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
      inputPath = target.full;
    }
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(inputPath === undefined ? [] : [inputPath], io.stdin));
    const chunks: Buffer<ArrayBufferLike>[] = input.lines === undefined
      ? byteChunks(data, input.bytes as number)
      : await lineChunks(data, input.lines);

    const capacity: number = (input.numeric === true ? 10 : 26) ** suffixLength;
    if (chunks.length > capacity) {
      throw new FsError(
        `Suffix length ${suffixLength} cannot name ${chunks.length} chunks.`,
        "invalid",
      );
    }

    const names: string[] = chunks.map((_chunk: Buffer<ArrayBufferLike>, index: number) : string => `${prefix}${suffix(
                                                                                                                  index,
                                                                                                                  suffixLength,
                                                                                                                  input.numeric === true,
                                                                                                                )}${additional}`);
    const targets: ResolvedTarget[] = [];
    for (const name of (((names as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      targets.push(await resolveOutputTarget(ctx.sandbox, name));
    }
    await ctx.permission.assert(
      targets.map((target: ResolvedTarget) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: outputBoundary(target.full) })),
    );
    await mapLimit(
            chunks,
            ctx.concurrency,
            async (chunk: Buffer<ArrayBufferLike>, index: number) : Promise<void> => {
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
    return textResult("", { files: names, chunks: chunks.length });
  },
};

function byteChunks(data: Buffer, size: number): Buffer[] {
  const chunks: Buffer[] = [];
  for (let offset: number = 0; offset < data.length; offset += size) chunks.push(data.subarray(offset, offset + size));
  return chunks.length === 0 ? [Buffer.alloc(0)] : chunks;
}

async function lineChunks(data: Buffer, size: number): Promise<Buffer[]> {
  const chunks: string[] = [];
  let current: string[] = [];
  for await (const line of (((lines({ async *[Symbol.asyncIterator]() : AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> { yield data; } }) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>)) {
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
