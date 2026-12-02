import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TArray<TString>; parents: TOptional<TBoolean>; ignoreNonEmpty: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), {
      minItems: 1,
      description: "Empty directories to remove, like `rmdir DIR...`.",
    }),
    parents: Type.Optional(
      Type.Boolean({ description: "Remove now-empty parent directories like `rmdir -p`." }),
    ),
    ignoreNonEmpty: Type.Optional(
      Type.Boolean({ description: "Ignore non-empty directories like `--ignore-fail-on-non-empty`." }),
    ),
    verbose: Type.Optional(Type.Boolean({ description: "Report each removed directory like `rmdir -v`." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const rmdirTool: ToolSpec<Input> = {
  name: "rmdir",
  description:
    "Remove one or more empty directories with Linux `rmdir` semantics (`-p`, `-v`, " +
    "`--ignore-fail-on-non-empty`). Symlinks and non-empty directories are refused.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { verbose?: boolean; parents?: boolean; ignoreNonEmpty?: boolean; paths: string[]; }): Promise<ToolResult> {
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

    return textResult(
      [...warnings, ...(input.verbose === true ? removed.map((item: string): string => `Directory removed: ${item}`) : [])].join(
        "\n",
      ),
      { removed },
    );
  },
};

interface RmdirOptions {
  verbose?: boolean;
  parents?: boolean;
  ignoreNonEmpty?: boolean;
}

/**
 * Remove one requested directory and its emptied parents.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @param {RmdirOptions} input - Tool input.
 * @param {string[]} removed - Removed paths.
 * @param {string[]} warnings - Report lines.
 * @returns {Promise<void>} Resolves once the path is handled.
 */
async function removeOne(
  ctx: RunContext,
  requested: string,
  input: RmdirOptions,
  removed: string[],
  warnings: string[],
): Promise<void> {
  const target: ResolvedTarget = await resolveDirectory(ctx, requested);
  if (!(await removeDirectory(
    target,
    requested,
    input,
    removed,
    warnings,
  ))) return;
  if (input.parents === true) {
    await removeParents(
      ctx,
      target.full,
      removed,
      warnings,
      input.verbose === true,
    );
  }
}

/**
 * Resolve and validate a directory removal target.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} requested - Requested path.
 * @returns {Promise<ResolvedTarget>} Resolved directory target.
 */
async function resolveDirectory(ctx: RunContext, requested: string): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
  ctx.sandbox.assertSafeToDelete(target.full);
  await ctx.permission.assert([
    {
      target,
      boundary: target.full,
      resource: ctx.sandbox.resource(target.full),
    },
  ]);

  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  if (stats.isSymbolicLink()) {
    throw new FsError(`"${requested}" is a symlink; use rm to remove the link.`, "not-directory");
  }
  if (!stats.isDirectory()) {
    throw new FsError(`"${requested}" is not a directory.`, "not-directory");
  }
  return target;
}

/**
 * Remove one empty directory, honouring the non-empty option.
 *
 * @param {ResolvedTarget} target - Resolved directory target.
 * @param {string} requested - Requested path.
 * @param {RmdirOptions} input - Tool input.
 * @param {string[]} removed - Removed paths.
 * @param {string[]} warnings - Report lines.
 * @returns {Promise<boolean>} True when the directory was removed.
 */
async function removeDirectory(
  target: ResolvedTarget,
  requested: string,
  input: RmdirOptions,
  removed: string[],
  warnings: string[],
): Promise<boolean> {
  try {
    await fs.rmdir(target.full);
  } catch (error: unknown) {
    if (isNonEmpty(error) && input.ignoreNonEmpty === true) {
      warnings.push(`rmdir: ignoring non-empty directory '${requested}'`);
      return false;
    }
    throw fromErrno(error);
  }

  removed.push(requested);
  if (input.verbose === true) warnings.push(`rmdir: removing directory, '${requested}'`);
  return true;
}

/**
 * @param {Parameters<ToolSpec<Input>["run"]>[0]} ctx
 * @param {string} start
 * @param {string[]} removed
 * @param {string[]} warnings
 * @param {boolean} verbose
 * @returns {Promise<void>}
 */
async function removeParents(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  start: string,
  removed: string[],
  warnings: string[],
  verbose: boolean,
): Promise<void> {
  let current: string = path.dirname(start);
  while (ctx.sandbox.isWithin(current) && current !== ctx.sandbox.root) {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(current);
    await ctx.permission.assert([
      {
        target,
        boundary: target.full,
        resource: ctx.sandbox.resource(target.full),
      },
    ]);
    try {
      await fs.rmdir(current);
      const label: string = ctx.sandbox.resource(current);
      removed.push(label);
      if (verbose) warnings.push(`rmdir: removing directory, '${label}'`);
    } catch (error: unknown) {
      if (isMissing(error) || isNonEmpty(error)) return;
      throw fromErrno(error);
    }
    current = path.dirname(current);
  }
}

/**
 * @param {unknown} error
 * @returns {boolean}
 */
function isNonEmpty(error: unknown): boolean {
  const code: string | undefined = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === "ENOTEMPTY" || code === "ENOTDIR" || code === "EEXIST";
}
