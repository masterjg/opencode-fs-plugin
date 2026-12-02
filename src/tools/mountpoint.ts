import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { fromErrno } from "../core/errors.js";
import { fs } from "../core/runtime.js";
import type { InputTarget } from "../core/targets.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { closedObject, flagField, readTool } from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; quiet: TOptional<TBoolean>; }> = closedObject({ paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1, description: "Paths to test." }), quiet: flagField("Print nothing; use the exit code (`-q`).") });
export const mountpointTool: ToolSpec<Input> = readTool<Input>("mountpoint", "Report whether paths are mount points by comparing device ids with their parent (`-q`).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const targets: CheckedPath[] = await checkPaths(ctx, input.paths, false);
  const lines: string[] = [];
  let allMounted: boolean = true;
  for (const target of targets) {
    const mounted: boolean = await isMountPoint(target.full);
    allMounted &&= mounted;
    const line: string | undefined = reportLine(target.requested, mounted, input.quiet === true);
    if (line !== undefined) lines.push(line);
  }
  return mountResult(lines, allMounted);
});

/** A requested path resolved through the sandbox and cleared by the permission gate. */
export type CheckedPath = InputTarget;

/** Wording for the two mount-point outcomes. */
const MOUNT_STATE: Readonly<{ yes: string; no: string }> = { yes: "a", no: "not a" };

/**
 * Resolves requested paths and asserts access to all of them.
 *
 * @param ctx - Run context.
 * @param requested - Requested paths in caller order.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved paths in caller order.
 */
export const checkPaths = async (ctx: RunContext, requested: readonly string[], follow: boolean): Promise<CheckedPath[]> => {
  const entries: CheckedPath[] = [];
  for (const item of requested) {
    const target: ResolvedTarget = await resolveTarget(ctx, item, follow);
    entries.push({ requested: item, full: target.full, target });
  }
  await ctx.permission.assert(entries.map(({ target, full }: CheckedPath): { target: ResolvedTarget; boundary: string; } => ({ target, boundary: full })));
  return entries;
};

/**
 * Resolves one requested path and asserts access to it.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved path.
 */
export const checkPath = async (ctx: RunContext, requested: string, follow: boolean): Promise<CheckedPath> => {
  const target: ResolvedTarget = await resolveTarget(ctx, requested, follow);
  await ctx.permission.assert([{ target, boundary: target.full }]);
  return { requested, full: target.full, target };
};

/**
 * Renders one mount-point report line.
 *
 * @param requested - Requested path.
 * @param mounted - Whether the path is a mount point.
 * @param quiet - Whether output is suppressed.
 * @returns Report line, or undefined when quiet.
 */
const reportLine = (requested: string, mounted: boolean, quiet: boolean): string | undefined => {
  if (quiet) return undefined;
  return `${requested} is ${mounted ? MOUNT_STATE.yes : MOUNT_STATE.no} mountpoint`;
};

/**
 * Shapes the command result and exit code.
 *
 * @param lines - Report lines.
 * @param allMounted - Whether every path is a mount point.
 * @returns Command result.
 */
const mountResult = (lines: string[], allMounted: boolean): ToolResult => textResult(
  lines.length > 0 ? `${lines.join("\n")}\n` : "",
  { mountpoints: allMounted },
  allMounted ? 0 : 1,
);

/**
 * Tests whether a resolved path is a mount point.
 *
 * @param full - Resolved absolute path.
 * @returns True when the path is a mount point.
 */
const isMountPoint = async (full: string): Promise<boolean> => {
  if (full === path.parse(full).root) return true;
  try {
    const [stats, parent]: [Stats, Stats] = await Promise.all([fs.stat(full), fs.stat(path.dirname(full))]);
    return stats.dev !== parent.dev;
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};

/**
 * Resolves one path, following its final symlink when asked.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param follow - Whether to follow a final symlink.
 * @returns The resolved sandbox target.
 */
const resolveTarget = async (ctx: RunContext, requested: string, follow: boolean): Promise<ResolvedTarget> => follow
  ? await ctx.sandbox.resolveFollow(requested)
  : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
