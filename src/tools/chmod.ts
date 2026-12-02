import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { parseMode } from "../core/mode.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const Schema: TObject<{ paths: TArray<TString>; mode: TOptional<TString>; reference: TOptional<TString>; recursive: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; verbose: TOptional<TBoolean>; changes: TOptional<TBoolean>; silent: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    mode: Type.Optional(Type.String({ description: "Octal or symbolic mode, e.g. 755 or u=rwx,go=rx." })),
    reference: Type.Optional(Type.String({ description: "Use another file's mode (`--reference`)." })),
    recursive: Type.Optional(Type.Boolean({ description: "Change modes recursively (`-R`)." })),
    noDereference: Type.Optional(Type.Boolean({ description: "Refuse to follow symlinks (`-h`)." })),
    verbose: Type.Optional(Type.Boolean({ description: "Report every changed path (`-v`)." })),
    changes: Type.Optional(Type.Boolean({ description: "Report only actual changes (`-c`)." })),
    silent: Type.Optional(Type.Boolean({ description: "Suppress most errors (`-f`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface ModeTarget {
  readonly target: ResolvedTarget;
  readonly directory: boolean;
}

interface ChmodOptions {
  readonly mode?: string;
  readonly reference?: string;
  readonly recursive?: boolean;
  readonly noDereference?: boolean;
  readonly verbose?: boolean;
  readonly changes?: boolean;
  readonly silent?: boolean;
}

export const chmodTool: ToolSpec<Input> = {
  name: "chmod",
  description:
    "Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`). " +
    "Supports octal and symbolic modes.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { recursive?: boolean; mode?: string; reference?: string; noDereference?: boolean; verbose?: boolean; changes?: boolean; silent?: boolean; paths: string[]; }) : Promise<ToolResult> {
    if (input.mode === undefined && input.reference === undefined) {
      throw new FsError("mode or reference is required.", "invalid");
    }
    const referenceMode: number | undefined = await referenceModeFor(ctx, input);
    const changed: string[] = [];
    for (const requested of input.paths) {
      const targets: ModeTarget[] = await modeTargets(
        ctx,
        requested,
        input,
      );
      await ctx.permission.assert(targets.map((entry: ModeTarget) : { target: ResolvedTarget; boundary: string; } => ({
        target: entry.target,
        boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? "directory" : "file"),
      })));
      for (const entry of targets) {
        if (await applyMode(
          ctx,
          entry.target,
          input,
          referenceMode,
        )) changed.push(entry.target.requested);
      }
    }
    return textResult(reportChanged(changed, input), { changed });
  },
};

/**
 * @param {RunContext} ctx
 * @param {ChmodOptions} input
 * @returns {Promise<number | undefined>}
 */
async function referenceModeFor(ctx: RunContext, input: ChmodOptions): Promise<number | undefined> {
  if (input.reference === undefined) return undefined;
  const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
  await ctx.permission.assert([{ target: reference, boundary: ctx.sandbox.boundaryFor(reference.full, "file") }]);
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(reference.full, input.reference);
  return num(stats.mode) & 0o7777;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {ChmodOptions} input
 * @returns {Promise<ModeTarget[]>}
 */
async function modeTargets(ctx: RunContext, requested: string, input: ChmodOptions): Promise<ModeTarget[]> {
  const root: ResolvedTarget = input.noDereference === true
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(root.full);
  const rootStats: Stats | BigIntStats = await ctx.sandbox.lstat(root.full, requested);
  const targets: ModeTarget[] = [{ target: root, directory: rootStats.isDirectory() }];
  if (input.recursive === true && rootStats.isDirectory()) {
    const walkEntries: WalkEntry[] = await walkAll(root.full, {
      recursive: true,
      signal: ctx.signal,
      concurrency: ctx.concurrency,
    });
    // Traversal symlinks are skipped: their targets were never resolved or gated.
    targets.push(...walkEntries
      .filter((entry: WalkEntry) : boolean => input.noDereference === true || !entry.stats.isSymbolicLink())
      .map((entry: WalkEntry) : ModeTarget => ({
        target: {
          full: entry.path,
          outside: root.outside,
          requested: entry.path,
          realAncestor: root.realAncestor,
        },
        directory: entry.stats.isDirectory(),
      })));
  }
  return targets;
}

/**
 * @param {RunContext} ctx
 * @param {ResolvedTarget} target
 * @param {boolean} noDereference
 * @returns {Promise<Stats | BigIntStats>}
 */
async function targetStats(ctx: RunContext, target: ResolvedTarget, noDereference: boolean): Promise<Stats | BigIntStats> {
  return noDereference
    ? await ctx.sandbox.lstat(target.full, target.requested)
    : await ctx.sandbox.stat(target.full, target.requested);
}

/**
 * @param {RunContext} ctx
 * @param {ResolvedTarget} target
 * @param {ChmodOptions} input
 * @param {number | undefined} referenceMode
 * @returns {Promise<boolean>}
 */
async function applyMode(ctx: RunContext, target: ResolvedTarget, input: ChmodOptions, referenceMode: number | undefined): Promise<boolean> {
  const noDereference: boolean = input.noDereference === true;
  const stats: Stats | BigIntStats = await targetStats(
    ctx,
    target,
    noDereference,
  );
  if (noDereference && stats.isSymbolicLink()) {
    throw new FsError(`"${target.requested}" is a symlink; -h is not supported on this platform.`, "unsupported");
  }
  const nextMode: number = referenceMode ?? parseMode(
    String(input.mode),
    num(stats.mode) & 0o7777,
    stats.isDirectory(),
  );
  const unchanged: boolean = isUnchanged(
    stats,
    nextMode,
    input.changes === true,
  );
  if (unchanged) return false;
  await changeMode(
    target.full,
    nextMode,
    input.silent === true,
  );
  return true;
}

/**
 * @param {BigIntStats | Stats} stats
 * @param {number} nextMode
 * @param {boolean} changesOnly
 * @returns {boolean}
 */
function isUnchanged(stats: Stats | BigIntStats, nextMode: number, changesOnly: boolean): boolean {
  return changesOnly && (num(stats.mode) & 0o7777) === nextMode;
}

/**
 * @param {string} full
 * @param {number} mode
 * @param {boolean} silent
 * @returns {Promise<void>}
 */
async function changeMode(full: string, mode: number, silent: boolean): Promise<void> {
  try {
    await fs.chmod(full, mode);
  } catch (error: unknown) {
    if (silent) return;
    throw fromErrno(error);
  }
}

/**
 * @param {readonly string[]} changed
 * @param {ChmodOptions} input
 * @returns {string}
 */
function reportChanged(changed: readonly string[], input: ChmodOptions): string {
  if (input.verbose !== true && input.changes !== true) return "";
  return changed.map((item: string) : string => `mode of '${item}' changed`).join("\n");
}
