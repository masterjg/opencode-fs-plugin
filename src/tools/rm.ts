import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { PermissionEntry } from "../core/permissions.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { closedObject, flagField, mutationTool } from "./cp.js";

/**
 * Builds a required or optional array of non-empty path strings.
 *
 * @param description - Schema description, or undefined to omit it.
 * @returns TypeBox array schema.
 */
export function pathList(description?: string): TArray<TString> {
  return Type.Array(Type.String({ minLength: 1 }), {
    minItems: 1,
    ...(description === undefined ? {} : { description }),
  });
}

/**
 * Builds a set of optional boolean flags from their descriptions.
 *
 * @param descriptions - Flag names and descriptions in schema order.
 * @returns Optional boolean schemas keyed by flag name.
 */
export function optionalFlags<Key extends string>(
  descriptions: Record<Key, string>,
): Record<Key, TOptional<TBoolean>> {
  const entries: [string, string][] = Object.entries(descriptions);
  return Object.fromEntries(
    entries.map(([name, description]) : [string, TOptional<TBoolean>] => [
      name,
      flagField(description),
    ]),
  ) as Record<Key, TOptional<TBoolean>>;
}

/**
 * Builds the permission entry for a target inside or outside the project.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param boundary - Boundary directory; defaults to the target itself.
 * @returns Permission entry.
 */
export function permissionEntry(
  ctx: RunContext,
  target: ResolvedTarget,
  boundary: string = target.full,
): PermissionEntry {
  return { target, boundary, resource: ctx.sandbox.resource(target.full) };
}

/**
 * Creates an empty removal report.
 *
 * @returns Empty removed-path and warning arrays.
 */
function emptyReport(): RemovalReport {
  return { removed: [], warnings: [] };
}

/** One per-path action with its position. */
type PathAction = (requested: string, index: number) => Promise<void>;

/**
 * Runs an action for each path in order.
 *
 * @param paths - Requested paths.
 * @param action - Action for one path.
 * @returns Resolves once every action is done.
 */
export async function eachPath(paths: readonly string[], action: PathAction): Promise<void> {
  for (const [index, requested] of paths.entries()) await action(requested, index);
}

/**
 * Formats report lines, suppressing them when verbose output is off.
 *
 * @param lines - Report lines.
 * @param verbose - Whether to include the lines.
 * @returns Joined report text.
 */
export function reportText(lines: readonly string[], verbose: boolean = true): string {
  return verbose ? lines.join("\n") : "";
}

/**
 * Reports whether an errno denotes a non-empty directory.
 *
 * @param error - Thrown value.
 * @returns True for a non-empty directory errno.
 */
export function isNonEmpty(error: unknown): boolean {
  const code: string | undefined = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === "ENOTEMPTY" || code === "ENOTDIR" || code === "EEXIST";
}

interface RemovalOptions { recursive?: boolean; force?: boolean; dir?: boolean; verbose?: boolean; }

export interface RemovalReport {
  removed: string[];
  warnings: string[];
}

export interface RemovalRequest<Options extends { verbose?: boolean } = RemovalOptions> {
  ctx: RunContext;
  requested: string;
  input: Options;
  report: RemovalReport;
}

export interface RemovalTask<Options extends { verbose?: boolean } = RemovalOptions> extends RemovalRequest<Options> {
  target: ResolvedTarget;
  stats: Stats | BigIntStats;
}

export interface RmdirOptions { parents?: boolean; ignoreNonEmpty?: boolean; verbose?: boolean; }

/**
 * Resolves and gates a path that is about to be created.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @returns Resolved target after permission approval.
 */
export async function resolveCreate(ctx: RunContext, requested: string): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(requested);
  await ctx.permission.assert([permissionEntry(ctx, target)]);
  return target;
}

/**
 * Resolves a path, treating a missing target as a no-op under `-f`.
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

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; recursive: TOptional<TBoolean>; force: TOptional<TBoolean>; dir: TOptional<TBoolean>; verbose: TOptional<TBoolean>; }> = closedObject({
  paths: pathList("Files, symlinks or directories to remove, like `rm FILE...`."),
  ...optionalFlags({ recursive: "Remove directories and their contents recursively (`-r`, `-R`).", force: "Ignore missing files and never prompt (`-f`).", dir: "Remove empty directories like `rm -d`.", verbose: "Report each removed path like `rm -v`." }),
});

export const rmTool: ToolSpec<Input> = mutationTool("rm", "Remove files, symlinks or directories with Linux `rm` semantics (`-r`, `-f`, `-d`, `-v`). " + "Symlinks are removed as links; their targets are never touched. The project root is a hard stop.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const report: RemovalReport = emptyReport();
  for (const requested of input.paths) {
    await removeOne({ ctx, requested, input, report });
  }
  return textResult(reportText(report.warnings, input.verbose), { removed: report.removed });
});

/**
 * Remove one requested path unless the force rules skip it.
 *
 * @param request - Removal request.
 * @returns Resolves once the path is handled.
 */
async function removeOne(request: RemovalRequest): Promise<void> {
  const target: ResolvedTarget | undefined = await resolveRemoval(
    request.ctx,
    request.requested,
    request.input.force === true,
  );
  if (target === undefined) return;
  request.ctx.sandbox.assertSafeToDelete(target.full);

  const stats: Stats | BigIntStats = await request.ctx.sandbox.lstat(target.full, request.requested);
  await request.ctx.permission.assert([
    permissionEntry(request.ctx, target, entryBoundary(request.ctx, target, stats)),
  ]);

  await removeEntry({ ...request, target, stats });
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
 * @param task - Removal task.
 * @returns Resolves once the entry is gone.
 */
async function removeEntry(task: RemovalTask): Promise<void> {
  try {
    await unlinkOrRemove(task);
  } catch (error: unknown) {
    if (task.input.force === true && isMissing(error)) return;
    if (error instanceof FsError) throw error;
    throw fromErrno(error);
  }
  task.report.removed.push(task.requested);
  if (task.input.verbose === true) task.report.warnings.push(`removed '${task.requested}'`);
}

/**
 * Unlink or remove the entry with the requested directory mode.
 *
 * @param task - Removal task.
 * @returns Resolves once the entry is gone.
 */
async function unlinkOrRemove(task: RemovalTask): Promise<void> {
  if (!task.stats.isDirectory() || task.stats.isSymbolicLink()) {
    await fs.unlink(task.target.full);
    return;
  }
  if (task.input.recursive === true) {
    await fs.rm(task.target.full, { recursive: true, force: false });
    return;
  }
  if (task.input.dir !== true) {
    throw new FsError(
      `"${task.requested}" is a directory; use recursive: true or dir: true.`,
      "not-file",
    );
  }
  await fs.rmdir(task.target.full);
}
