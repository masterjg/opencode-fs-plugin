import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { parseSize } from "../core/format.js";
import { num } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TArray<TString>; size: TOptional<TString>; reference: TOptional<TString>; noCreate: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    size: Type.Optional(Type.String({ description: "Target size, optionally relative with leading + or -, e.g. 10M." })),
    reference: Type.Optional(Type.String({ description: "Use another file's size (`-r`)." })),
    noCreate: Type.Optional(Type.Boolean({ description: "Do not create missing files (`-c`)." })),
    noDereference: Type.Optional(Type.Boolean({ description: "Do not follow a final symlink (`-o`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

export const truncateTool: ToolSpec<Input> = {
  name: "truncate",
  description:
    "Shrink or extend files to a size with Linux `truncate` semantics (`-s`, `-r`, `-c`, `-o`). " +
    "Sizes accept K, M, G, T, P and E suffixes.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { reference?: string; noDereference?: boolean; size?: string; noCreate?: boolean; paths: string[]; }) : Promise<ToolResult> {
    assertSizeInput(input);
    const referenceSize: number = (await referenceSizeOf(ctx, input)) ?? 0;
    const changed: string[] = [];
    for (const requested of input.paths) {
      if (await truncateOne(
        ctx,
        requested,
        input,
        referenceSize,
      )) changed.push(requested);
    }
    return textResult("", { changed });
  },
};

/**
 * @param {Input} input
 */
function assertSizeInput(input: Input): void {
  if (input.size === undefined && input.reference === undefined) {
    throw new FsError("size or reference is required.", "invalid");
  }
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @returns {Promise<number | undefined>}
 */
async function referenceSizeOf(ctx: RunContext, input: Input): Promise<number | undefined> {
  if (input.reference === undefined) return undefined;
  const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
  await ctx.permission.assert([{ target: reference, boundary: ctx.sandbox.boundaryFor(reference.full, "file") }]);
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(reference.full, input.reference);
  return num(stats.size);
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {Input} input
 * @param {number} referenceSize
 * @returns {Promise<boolean>}
 */
async function truncateOne(
  ctx: RunContext,
  requested: string,
  input: Input,
  referenceSize: number,
): Promise<boolean> {
  const target: ResolvedTarget = input.noDereference === true
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveForWrite(requested);
  let stats: FileStats | undefined = await lstatOptional(
    ctx,
    target.full,
    requested,
  );
  await ctx.permission.assert([{
    target,
    boundary: ctx.sandbox.boundaryFor(target.full, stats?.isDirectory() === true ? "directory" : "file"),
  }]);
  if (stats === undefined) {
    if (input.noCreate === true) return false;
    stats = await createTarget(
      ctx,
      target.full,
      requested,
    );
  }

  const desired: number = desiredSize(
    num(stats.size),
    input.size,
    referenceSize,
  );
  if (desired < 0) throw new FsError(`Size is negative: ${String(desired)}`, "invalid");
  await applyTruncate(
    target.full,
    desired,
    input.noDereference === true,
  );
  return true;
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {string} requested
 * @returns {Promise<FileStats | undefined>}
 */
async function lstatOptional(ctx: RunContext, full: string, requested: string): Promise<FileStats | undefined> {
  try {
    return await ctx.sandbox.lstat(full, requested);
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== "not-found") throw error;
    return undefined;
  }
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {string} requested
 * @returns {Promise<FileStats>}
 */
async function createTarget(ctx: RunContext, full: string, requested: string): Promise<FileStats> {
  try {
    const handle: fs.FileHandle = await fs.open(full, "a");
    await handle.close();
    return await ctx.sandbox.lstat(full, requested);
  } catch (openError: unknown) {
    throw fromErrno(openError);
  }
}

/**
 * @param {string} full
 * @param {number} desired
 * @param {boolean} noDereference
 * @returns {Promise<void>}
 */
async function applyTruncate(full: string, desired: number, noDereference: boolean): Promise<void> {
  try {
    if (noDereference) {
      const handle: fs.FileHandle = await fs.open(full, constants.O_WRONLY | constants.O_NOFOLLOW);
      try {
        await handle.truncate(desired);
      } finally {
        await handle.close();
      }
    } else {
      await fs.truncate(full, desired);
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * @param {number} current
 * @param {string | undefined} size
 * @param {number} referenceSize
 * @returns {number}
 */
function desiredSize(current: number, size: string | undefined, referenceSize: number): number {
  return size === undefined ? referenceSize : relativeSize(current, size);
}

/**
 * @param {number} current
 * @param {string} value
 * @returns {number}
 */
function relativeSize(current: number, value: string): number {
  const sign: 0 | 1 | -1 = value.startsWith("+") ? 1 : value.startsWith("-") ? -1 : 0;
  const body: string = sign === 0 ? value : value.slice(1);
  const parsed: number = parseSize(body);
  return sign === 0 ? parsed : current + sign * parsed;
}
