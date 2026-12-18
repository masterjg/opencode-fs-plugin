import type { BigIntStats, Stats } from "node:fs";
import { closedObject, flagField, mutationTool } from "./cp.js";
import { fromErrno, FsError, isMissing } from "../core/errors.js";
import { pathList, permissionEntry, reportText } from "./rm-shared.js";
import type { RemovalOptions, RemovalOutcome, RemovalReport, RemovalRequest, RemovalTask, RmdirOptions } from "./rm-types.js";
import { type RunContext, textResult, type ToolResult, type ToolSpec } from "../core/types.js";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";
import type { ResolvedTarget } from "../core/sandbox.js";

export type { RemovalOptions, RemovalOutcome, RemovalReport, RemovalRequest, RemovalTask, RmdirOptions };
/**
 * Creates an empty removal report.
 *
 * @returns Empty removed-path and warning arrays.
 */
const emptyReport = function emptyReport(): RemovalReport {
  return { removed: [], warnings: [] };
};
/**
 * Resolves a path, treating a missing target as a no-op under `-f`.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param force - Whether missing paths are ignored.
 * @returns Resolved target, if it exists.
 */
const resolveRemoval = async function resolveRemoval(
  ctx: DeepReadonly<RunContext>,
  requested: string,
  force: boolean,
): Promise<ResolvedTarget | undefined> {
  try {
    return await ctx.sandbox.resolveExisting(requested);
  } catch (error: unknown) {
    if (force && error instanceof FsError && error.code === "not-found") {return NO_VALUE;}
    throw error;
  }
};
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ dir: TOptional<TBoolean>; force: TOptional<TBoolean>; paths: TArray<TString>; recursive: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({
  dir: flagField("Remove empty directories like `rm -d`."),
  force: flagField("Ignore missing files and never prompt (`-f`)."),
  paths: pathList("Files, symlinks or directories to remove, like `rm FILE...`."),
  recursive: flagField("Remove directories and their contents recursively (`-r`, `-R`)."),
  verbose: flagField("Report each removed path like `rm -v`."),
});
/**
 * Pick the permission boundary for a removal target.
 *
 * @param ctx - Run context.
 * @param target - Removal target.
 * @param stats - Target stats.
 * @returns Permission boundary.
 */
const entryBoundary = function entryBoundary(ctx: DeepReadonly<RunContext>, target: DeepReadonly<ResolvedTarget>, stats: DeepReadonly<Stats | BigIntStats>): string {
  if (stats.isDirectory() && !stats.isSymbolicLink()) {return target.full;}
  return ctx.sandbox.boundaryFor(target.full, "file");
};
/**
 * Unlink or remove the entry with the requested directory mode.
 *
 * @param task - Removal task.
 * @returns Resolves once the entry is gone.
 */
const unlinkOrRemove = async function unlinkOrRemove(task: DeepReadonly<RemovalTask>): Promise<void> {
  if (!task.stats.isDirectory() || task.stats.isSymbolicLink()) {
    await fs.unlink(task.target.full);
    return;
  }
  if ((task.input.recursive ?? false)) {
    await fs.rm(task.target.full, { force: false, recursive: true });
    return;
  }
  if (!(task.input.dir ?? false)) {
    throw new FsError(
      `"${task.requested}" is a directory; use recursive: true or dir: true.`,
      "not-file",
    );
  }
  await fs.rmdir(task.target.full);
};
/**
 * Remove one entry, reporting whether it is gone.
 *
 * @param task - Removal task.
 * @returns Removed paths and warnings.
 */
const removalFailure = function removalFailure(task: DeepReadonly<RemovalTask>, error: unknown): RemovalOutcome {
  if ((task.input.force ?? false) && isMissing(error)) {return { removed: [], warnings: [] };}
  if (error instanceof FsError) {throw error;}
  throw fromErrno(error);
};

const removedWarnings = function removedWarnings(task: DeepReadonly<RemovalTask>): string[] {
  return (task.input.verbose ?? false) ? [`removed '${task.requested}'`] : [];
};

const removeEntry = async function removeEntry(task: DeepReadonly<RemovalTask>): Promise<RemovalOutcome> {
  try {
    await unlinkOrRemove(task);
  } catch (error: unknown) {
    return removalFailure(task, error);
  }
  return { removed: [task.requested], warnings: removedWarnings(task) };
};
/**
 * Remove one requested path unless the force rules skip it.
 *
 * @param request - Removal request.
 * @returns Removed paths and warnings.
 */
const removeOne = async function removeOne(request: DeepReadonly<RemovalRequest>): Promise<RemovalOutcome> {
  const target: ResolvedTarget | undefined = await resolveRemoval(
    request.ctx,
    request.requested,
    request.input.force ?? false,
  );
  if (typeof target === "undefined") {return { removed: [], warnings: [] };}
  request.ctx.sandbox.assertSafeToDelete(target.full);
  const stats: Stats | BigIntStats = await request.ctx.sandbox.lstat(target.full, request.requested);
  await request.ctx.permission.assert([
    permissionEntry(request.ctx, target, entryBoundary(request.ctx, target, stats)),
  ]);
  return await removeEntry({ ...request, stats, target });
};
export const rmTool: ToolSpec<Input> = mutationTool("rm", "Remove files, symlinks or directories with Linux `rm` semantics (`-r`, `-f`, `-d`, `-v`). Symlinks are removed as links; their targets are never touched. The project root is a hard stop.", inputSchema, async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const report: RemovalReport = emptyReport();
  await eachSequential(input.paths, async (requested): Promise<void> => {
    const outcome: RemovalOutcome = await removeOne({ ctx, input, requested });
    report.removed.push(...outcome.removed);
    report.warnings.push(...outcome.warnings);
  });
  return textResult(reportText(report.warnings, input.verbose), { removed: report.removed });
});