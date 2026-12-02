import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TArray<TString>; recursive: TOptional<TBoolean>; force: TOptional<TBoolean>; dir: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), {
      minItems: 1,
      description: "Files, symlinks or directories to remove, like `rm FILE...`.",
    }),
    recursive: Type.Optional(
      Type.Boolean({ description: "Remove directories and their contents recursively (`-r`, `-R`)." }),
    ),
    force: Type.Optional(Type.Boolean({ description: "Ignore missing files and never prompt (`-f`)." })),
    dir: Type.Optional(Type.Boolean({ description: "Remove empty directories like `rm -d`." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report each removed path like `rm -v`." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const rmTool: ToolSpec<Input> = {
  name: "rm",
  description:
    "Remove files, symlinks or directories with Linux `rm` semantics (`-r`, `-f`, `-d`, `-v`). " +
    "Symlinks are removed as links; their targets are never touched. The project root is a hard stop.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { recursive?: boolean; force?: boolean; dir?: boolean; verbose?: boolean; paths: string[]; }): Promise<ToolResult> {
    const removed: string[] = [];
    const warnings: string[] = [];

    for (const requested of input.paths) {
      await removeOne(
        ctx,
        requested,
        input,
        removed,
        warnings,
      );
    }

    return textResult(warnings.join("\n"), { removed });
  },
};

interface RmOptions {
  recursive?: boolean;
  force?: boolean;
  dir?: boolean;
  verbose?: boolean;
}

/**
 * Remove one requested path unless the force rules skip it.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Tool input.
 * @param removed - Removed paths.
 * @param warnings - Verbose report lines.
 * @returns Resolves once the path is handled.
 */
async function removeOne(
  ctx: RunContext,
  requested: string,
  input: RmOptions,
  removed: string[],
  warnings: string[],
): Promise<void> {
  const target: ResolvedTarget | undefined = await resolveRemoval(
    ctx,
    requested,
    input.force === true,
  );
  if (target === undefined) return;
  ctx.sandbox.assertSafeToDelete(target.full);

  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  await ctx.permission.assert([
    {
      target,
      boundary: entryBoundary(
        ctx,
        target,
        stats,
      ),
      resource: ctx.sandbox.resource(target.full),
    },
  ]);

  await removeEntry(
    target.full,
    requested,
    stats,
    input,
    removed,
    warnings,
  );
}

/**
 * Resolve a path, treating a missing target as a no-op under `-f`.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param force - Whether missing paths are ignored.
 * @returns Resolved target, if it exists.
 */
async function resolveRemoval(
  ctx: RunContext,
  requested: string,
  force: boolean,
): Promise<ResolvedTarget | undefined> {
  try {
    return await ctx.sandbox.resolveExisting(requested);
  } catch (error: unknown) {
    if (force && error instanceof FsError && error.code === "not-found") return undefined;
    throw error;
  }
}

/**
 * Pick the permission boundary for a removal target.
 *
 * @param ctx - Run context.
 * @param target - Removal target.
 * @param stats - Target stats.
 * @returns Permission boundary.
 */
function entryBoundary(ctx: RunContext, target: ResolvedTarget, stats: Stats | BigIntStats): string {
  if (stats.isDirectory() && !stats.isSymbolicLink()) return target.full;
  return ctx.sandbox.boundaryFor(target.full, "file");
}

/**
 * Remove one entry, reporting whether it is gone.
 *
 * @param full - Resolved path.
 * @param requested - Requested path.
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @param removed - Removed paths.
 * @param warnings - Verbose report lines.
 * @returns Resolves once the entry is gone.
 */
async function removeEntry(
  full: string,
  requested: string,
  stats: Stats | BigIntStats,
  input: RmOptions,
  removed: string[],
  warnings: string[],
): Promise<void> {
  try {
    await performRemoval(
      full,
      requested,
      stats,
      input,
    );
  } catch (error: unknown) {
    if (input.force === true && isMissing(error)) return;
    if (error instanceof FsError) throw error;
    throw fromErrno(error);
  }
  removed.push(requested);
  if (input.verbose === true) warnings.push(`removed '${requested}'`);
}

/**
 * Unlink or remove the entry with the requested directory mode.
 *
 * @param full - Resolved path.
 * @param requested - Requested path.
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns Resolves once the entry is gone.
 */
async function performRemoval(
  full: string,
  requested: string,
  stats: Stats | BigIntStats,
  input: RmOptions,
): Promise<void> {
  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    await fs.unlink(full);
    return;
  }
  if (input.recursive === true) {
    await fs.rm(full, { recursive: true, force: false });
    return;
  }
  if (input.dir !== true) {
    throw new FsError(
      `"${requested}" is a directory; use recursive: true or dir: true.`,
      "not-file",
    );
  }
  await fs.rmdir(full);
}
