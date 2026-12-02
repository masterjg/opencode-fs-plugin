import { Type, type Static } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { parseMode } from "../core/mode.js";
import { textResult, type ToolSpec } from "../core/types.js";
import { boolField, closedObject, textField } from "../core/text-tool.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

interface ModeTarget {
  readonly target: ResolvedTarget;
  readonly directory: boolean;
}

interface ModeChange {
  readonly ctx: RunContext;
  readonly target: ResolvedTarget;
  readonly input: Input;
  readonly referenceMode: number | undefined;
}

const Schema = closedObject({
  paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }), mode: textField("Octal or symbolic mode, e.g. 755 or u=rwx,go=rx."), reference: textField("Use another file's mode (`--reference`)."),
  recursive: Type.Optional(Type.Boolean({ description: "Change modes recursively (`-R`)." })), noDereference: boolField("Refuse to follow symlinks (`-h`)."), verbose: Type.Optional(Type.Boolean({ description: "Report every changed path (`-v`)." })), changes: boolField("Report only actual changes (`-c`)."), silent: Type.Optional(Type.Boolean({ description: "Suppress most errors (`-f`)." })),
});

type Input = Static<typeof Schema>;

/**
 * Reads the mode bits of the `--reference` file, if one was requested.
 *
 * @param ctx - Run context.
 * @param input - Parsed chmod input.
 * @returns The reference mode, or undefined.
 */
const referenceModeFor = async (ctx: RunContext, input: Input): Promise<number | undefined> => {
  if (input.reference === undefined) return undefined;
  const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
  await ctx.permission.assert([{ target: reference, boundary: ctx.sandbox.boundaryFor(reference.full, "file") }]);
  return num((await ctx.sandbox.lstat(reference.full, input.reference)).mode) & 0o7777;
};

/**
 * Resolves one requested path plus its recursive children into mode targets.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Parsed chmod input.
 * @returns The target list, root first.
 */
const modeTargets = async (ctx: RunContext, requested: string, input: Input): Promise<ModeTarget[]> => {
  const root: ResolvedTarget = input.noDereference === true ? await ctx.sandbox.resolveForCreate(requested) : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(root.full);
  const rootStats: Stats | BigIntStats = await ctx.sandbox.lstat(root.full, requested);
  const targets: ModeTarget[] = [{ target: root, directory: rootStats.isDirectory() }];
  if (input.recursive !== true || !rootStats.isDirectory()) return targets;
  const walkEntries: WalkEntry[] = await walkAll(root.full, { recursive: true, signal: ctx.signal, concurrency: ctx.concurrency });
  // Traversal symlinks are skipped: their targets were never resolved or gated.
  targets.push(...walkEntries.filter((entry: WalkEntry): boolean => input.noDereference === true || !entry.stats.isSymbolicLink()).map((entry: WalkEntry): ModeTarget => ({ target: { full: entry.path, outside: root.outside, requested: entry.path, realAncestor: root.realAncestor }, directory: entry.stats.isDirectory() })));
  return targets;
};

/**
 * Applies one mode change to a resolved target.
 *
 * @param change - Mode change fields.
 * @returns True when the mode was changed.
 */
const applyMode = async (change: ModeChange): Promise<boolean> => {
  const { target, input, referenceMode } = change;
  const stats: Stats | BigIntStats = await entryStats(change);
  if (input.noDereference === true && stats.isSymbolicLink()) throw new FsError(`"${target.requested}" is a symlink; -h is not supported on this platform.`, "unsupported");
  const nextMode: number = referenceMode ?? parseMode(String(input.mode), num(stats.mode) & 0o7777, stats.isDirectory());
  if (input.changes === true && (num(stats.mode) & 0o7777) === nextMode) return false;
  await chmodQuietly(target.full, nextMode, input.silent === true);
  return true;
};

/**
 * Stats a target, following symlinks unless `-h` was requested.
 *
 * @param change - Mode change fields.
 * @returns The entry stats.
 */
async function entryStats(change: ModeChange): Promise<Stats | BigIntStats> {
  const { ctx, target, input } = change;
  if (input.noDereference === true) return await ctx.sandbox.lstat(target.full, target.requested);
  return await ctx.sandbox.stat(target.full, target.requested);
}

/**
 * Applies the mode, swallowing the error when `-f` was requested.
 *
 * @param full - Resolved target path.
 * @param mode - Mode bits to apply.
 * @param silent - Whether errors are suppressed.
 * @returns Resolves once the call settles.
 */
async function chmodQuietly(full: string, mode: number, silent: boolean): Promise<void> {
  try { await fs.chmod(full, mode); } catch (error: unknown) { if (!silent) throw fromErrno(error); }
}

/**
 * Renders the per-path change report.
 *
 * @param changed - Changed paths.
 * @param input - Parsed chmod input.
 * @returns The report text, or an empty string.
 */
function reportChanged(changed: readonly string[], input: Input): string {
  if (input.verbose !== true && input.changes !== true) return "";
  return changed.map((item: string): string => `mode of '${item}' changed`).join("\n");
}

/**
 * Applies the requested mode to every path, resolving a reference file once.
 *
 * @param ctx - Run context.
 * @param input - Parsed chmod input.
 * @returns The list of changed paths.
 */
const runChmod = async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  if (input.mode === undefined && input.reference === undefined) throw new FsError("mode or reference is required.", "invalid");
  const referenceMode: number | undefined = await referenceModeFor(ctx, input);
  const changed: string[] = [];
  for (const requested of input.paths) {
    const targets: ModeTarget[] = await modeTargets(ctx, requested, input);
    await ctx.permission.assert(targets.map((entry: ModeTarget): { target: ResolvedTarget; boundary: string } => ({ target: entry.target, boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? "directory" : "file") })));
    for (const entry of targets) if (await applyMode({ ctx, target: entry.target, input, referenceMode })) changed.push(entry.target.requested);
  }
  return textResult(reportChanged(changed, input), { changed });
};

export const chmodTool: ToolSpec<Input> = { schema: Schema, name: "chmod", description: "Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`). Supports octal and symbolic modes.", mutates: true, pipeable: false, run: runChmod };
