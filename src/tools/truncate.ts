import type { FileHandle } from "node:fs/promises";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { referenceStats } from "../core/fsutil.js";
import { fs } from "../core/runtime.js";
import { constants } from "node:fs";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { parseSize } from "../core/format.js";
import { num } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import {
  changedPaths,
  closedObject,
  flagField,
  mutationTool,
  stringField,
  withPreparedTarget,
} from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; size: TOptional<TString>; reference: TOptional<TString>; noCreate: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; }> = closedObject({
  paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
  size: stringField("Target size, optionally relative with leading + or -, e.g. 10M."),
  reference: stringField("Use another file's size (`-r`)."),
  noCreate: flagField("Do not create missing files (`-c`)."),
  noDereference: Type.Optional(Type.Boolean({
    description: "Do not follow a final symlink (`-o`).",
  })),
});

export const truncateTool: ToolSpec<Input> = mutationTool("truncate", "Shrink or extend files to a size with Linux `truncate` semantics (`-s`, `-r`, `-c`, `-o`). " + "Sizes accept K, M, G, T, P and E suffixes.", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  assertSizeInput(input);
  const referenceSize: number = (await referenceSizeOf(ctx, input)) ?? 0;
  return textResult("", {
    changed: await changedPaths(input.paths, (requested: string) : Promise<boolean> => withPreparedTarget(ctx, requested, input, async (target: ResolvedTarget, stats: Stats | BigIntStats) : Promise<void> => {
      const desired: number = desiredSize(num(stats.size), input.size, referenceSize);
      if (desired < 0) throw new FsError(`Size is negative: ${String(desired)}`, "invalid");
      await applyTruncate(target.full, desired, input.noDereference === true);
    })),
  });
});

/**
 * @param input -
 */
function assertSizeInput(input: Input): void {
  if (input.size === undefined && input.reference === undefined) {
    throw new FsError("size or reference is required.", "invalid");
  }
}

/**
 * @param ctx -
 * @param input -
 * @returns
 */
async function referenceSizeOf(ctx: RunContext, input: Input): Promise<number | undefined> {
  if (input.reference === undefined) return undefined;
  const stats: Stats | BigIntStats = await referenceStats(ctx, input.reference);
  return num(stats.size);
}

/**
 * @param full -
 * @param desired -
 * @param noDereference -
 * @returns
 */
async function applyTruncate(full: string, desired: number, noDereference: boolean): Promise<void> {
  try {
    if (noDereference) {
      const handle: FileHandle = await fs.open(full, constants.O_WRONLY | constants.O_NOFOLLOW);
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
 * @param current -
 * @param size -
 * @param referenceSize -
 * @returns
 */
function desiredSize(current: number, size: string | undefined, referenceSize: number): number {
  return size === undefined ? referenceSize : relativeSize(current, size);
}

/**
 * @param current -
 * @param value -
 * @returns
 */
function relativeSize(current: number, value: string): number {
  const sign: 0 | 1 | -1 = value.startsWith("+") ? 1 : value.startsWith("-") ? -1 : 0;
  const body: string = sign === 0 ? value : value.slice(1);
  const parsed: number = parseSize(body);
  return sign === 0 ? parsed : current + sign * parsed;
}
