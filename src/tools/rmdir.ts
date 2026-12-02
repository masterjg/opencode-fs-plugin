import { type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { closedObject, flagField, mutationTool } from "./cp.js";
import {
  eachPath,
  isNonEmpty,
  optionalFlags,
  pathList,
  permissionEntry,
  reportText,
  type RemovalReport,
  type RemovalRequest,
  type RemovalTask,
  type RmdirOptions,
} from "./rm.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; parents: TOptional<TBoolean>; ignoreNonEmpty: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({ paths: pathList("Empty directories to remove, like `rmdir DIR...`."), ...optionalFlags({ parents: "Remove now-empty parent directories like `rmdir -p`.", ignoreNonEmpty: "Ignore non-empty directories like `--ignore-fail-on-non-empty`." }), verbose: flagField("Report each removed directory like `rmdir -v`.") });

export const rmdirTool: ToolSpec<Input> = mutationTool("rmdir", "Remove one or more empty directories with Linux `rmdir` semantics (`-p`, `-v`, " + "`--ignore-fail-on-non-empty`). Symlinks and non-empty directories are refused.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const report: RemovalReport = { removed: [], warnings: [] };
  await eachPath(input.paths, (requested: string) : Promise<void> =>
    removeOne({ ctx, requested, input, report }));
  return textResult(
    reportText([
      ...report.warnings,
      ...(input.verbose === true ? report.removed.map((item: string): string => `Directory removed: ${item}`) : []),
    ]),
    { removed: report.removed },
  );
});

/**
 * Remove one requested directory and its emptied parents.
 *
 * @param request - Removal request.
 * @returns Resolves once the path is handled.
 */
async function removeOne(request: RemovalRequest<RmdirOptions>): Promise<void> {
  const target: ResolvedTarget = await request.ctx.sandbox.resolveExisting(request.requested);
  request.ctx.sandbox.assertSafeToDelete(target.full);
  await request.ctx.permission.assert([permissionEntry(request.ctx, target)]);

  const stats: Stats | BigIntStats = await request.ctx.sandbox.lstat(target.full, request.requested);
  if (stats.isSymbolicLink()) {
    throw new FsError(`"${request.requested}" is a symlink; use rm to remove the link.`, "not-directory");
  }
  if (!stats.isDirectory()) {
    throw new FsError(`"${request.requested}" is not a directory.`, "not-directory");
  }

  if (!(await removeDirectory({ ...request, target, stats }))) return;
  if (request.input.parents === true) await removeParents(request, target.full);
}

/**
 * Remove one empty directory, honouring the non-empty option.
 *
 * @param task - Removal task.
 * @returns True when the directory was removed.
 */
async function removeDirectory(task: RemovalTask<RmdirOptions>): Promise<boolean> {
  try {
    await fs.rmdir(task.target.full);
  } catch (error: unknown) {
    if (isNonEmpty(error) && task.input.ignoreNonEmpty === true) {
      task.report.warnings.push(`rmdir: ignoring non-empty directory '${task.requested}'`);
      return false;
    }
    throw fromErrno(error);
  }

  task.report.removed.push(task.requested);
  if (task.input.verbose === true) task.report.warnings.push(`rmdir: removing directory, '${task.requested}'`);
  return true;
}

/**
 * Remove now-empty parents up to the sandbox root.
 *
 * @param request - Removal request.
 * @param start - Removed directory path.
 * @returns Resolves once a parent is missing, non-empty, or the root is reached.
 */
async function removeParents(
  request: RemovalRequest<RmdirOptions>,
  start: string,
): Promise<void> {
  let current: string = path.dirname(start);
  while (request.ctx.sandbox.isWithin(current) && current !== request.ctx.sandbox.root) {
    const target: ResolvedTarget = await request.ctx.sandbox.resolveExisting(current);
    await request.ctx.permission.assert([permissionEntry(request.ctx, target)]);
    try {
      await fs.rmdir(current);
      const label: string = request.ctx.sandbox.resource(current);
      request.report.removed.push(label);
      if (request.input.verbose === true) request.report.warnings.push(`rmdir: removing directory, '${label}'`);
    } catch (error: unknown) {
      if (isMissing(error) || isNonEmpty(error)) return;
      throw fromErrno(error);
    }
    current = path.dirname(current);
  }
}
