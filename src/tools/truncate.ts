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
  if (input.size === undefined && input.reference === undefined) {
    throw new FsError("size or reference is required.", "invalid");
  }
  const referenceSize: number = input.reference === undefined ? 0 : num((await referenceStats(ctx, input.reference)).size);
  const changed: string[] = await changedPaths(input.paths, (requested: string) : Promise<boolean> => withPreparedTarget(ctx, requested, input, async (target: ResolvedTarget, stats: Stats | BigIntStats) : Promise<void> => {
    const desired: number = resizeTarget(num(stats.size), { size: input.size, referenceSize });
    if (desired < 0) throw new FsError(`Size is negative: ${String(desired)}`, "invalid");
    await applyTruncate({ full: target.full, desired, noDereference: input.noDereference === true });
  }));
  return textResult("", { changed });
});

/**
 * Computes the target size from an absolute or relative request.
 *
 * @param current - Current file size.
 * @param request - Requested size and reference fallback.
 * @returns The target size in bytes.
 */
function resizeTarget(current: number, request: { readonly size: string | undefined; readonly referenceSize: number }): number {
  const { size, referenceSize } = request;
  if (size === undefined) return referenceSize;
  const sign: number = size.startsWith("+") ? 1 : size.startsWith("-") ? -1 : 0;
  const amount: number = parseSize(sign === 0 ? size : size.slice(1));
  return sign === 0 ? amount : current + sign * amount;
}

/**
 * Applies a size, optionally refusing to follow a final symlink.
 *
 * @param request - Resolved path, target size and no-follow switch.
 * @returns Resolves once the size is applied.
 */
async function applyTruncate(request: { readonly full: string; readonly desired: number; readonly noDereference: boolean }): Promise<void> {
  const { full, desired, noDereference } = request;
  try {
    if (!noDereference) {
      await fs.truncate(full, desired);
      return;
    }
    const handle: FileHandle = await fs.open(full, constants.O_WRONLY | constants.O_NOFOLLOW);
    try {
      await handle.truncate(desired);
    } finally {
      await handle.close();
    }
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}
