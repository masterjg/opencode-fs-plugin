/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; offset: TOptional<TInteger>; length: TOptional<TInteger>; width: TOptional<TInteger>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to dump. Omit to read stdin." })),
    offset: Type.Optional(Type.Integer({ minimum: 0, description: "Start byte offset. Default: 0." })),
    length: Type.Optional(Type.Integer({ minimum: 1, description: "Maximum bytes to dump." })),
    width: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 64,
        description: "Bytes per line. Default: 16.",
      }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const odTool: ToolSpec<Input> = {
  name: "od",
  description:
    "Hex dump files or stdin with offsets and an ASCII column (`-j`, `-N`, `-w`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { length?: number; paths?: string[]; width?: number; offset?: number; }, io: IO): Promise<ToolResult> {
    const targets: Target[] = await resolveTargets(ctx, input.paths ?? []);
    const data: Buffer<ArrayBufferLike> = await collect(inputStream(targets.map((target: Target): string => target.full), io.stdin));
    const offset: number = input.offset ?? 0;
    const end: number = input.length === undefined ? data.length : Math.min(data.length, offset + input.length);
    const slice: Buffer<ArrayBufferLike> = data.subarray(offset, end);
    const lines: string[] = dumpLines(
      slice,
      offset,
      input.width ?? 16,
    );
    return textResult(lines.length > 0 ? `${lines.join("\n")}\n` : "", { bytes: slice.length });
  },
};

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

/**
 * Resolve the requested paths and assert access for all of them.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string[]} paths - Requested paths.
 * @returns {Promise<Target[]>} Resolved targets.
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map(({ target }: Target): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * Render the hex dump rows of one slice.
 *
 * @param {Buffer} slice - Bytes to dump.
 * @param {number} offset - Byte offset of the slice.
 * @param {number} width - Bytes per row.
 * @returns {string[]} Dump rows.
 */
function dumpLines(slice: Buffer, offset: number, width: number): string[] {
  const lines: string[] = [];
  for (let position: number = 0; position < slice.length; position += width) {
    const row: Buffer<ArrayBufferLike> = slice.subarray(position, position + width);
    const hex: string = hexGroups(row).padEnd(width * 3 - 1, " ");
    lines.push(`${(offset + position).toString(16).padStart(8, "0")}: ${hex}  ${asciiColumn(row)}`);
  }
  return lines;
}

/**
 * Render the two-byte hex groups of one row.
 *
 * @param {Buffer} row - Row bytes.
 * @returns {string} Space-separated hex groups.
 */
function hexGroups(row: Buffer): string {
  const groups: string[] = [];
  for (let index: number = 0; index < row.length; index += 2) {
    groups.push(row.subarray(index, index + 2).toString("hex").padEnd(4, " "));
  }
  return groups.join(" ");
}

/**
 * Render the printable ASCII column of one row.
 *
 * @param {Buffer} row - Row bytes.
 * @returns {string} ASCII column.
 */
function asciiColumn(row: Buffer): string {
  return [...row].map((byte: number): string => (byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : ".")).join("");
}
