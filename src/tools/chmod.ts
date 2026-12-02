import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { num, walkAll } from "../core/fsutil.js";
import { parseMode } from "../core/mode.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const FIELDS = {
  string: (description: string): TOptional<TString> => Type.Optional(Type.String({ description })),
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  paths: (): TArray<TString> => Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
};

const Schema = Type.Object(
  {
    paths: FIELDS.paths(),
    mode: FIELDS.string("Octal or symbolic mode, e.g. 755 or u=rwx,go=rx."),
    reference: FIELDS.string("Use another file's mode (`--reference`)."),
    recursive: FIELDS.bool("Change modes recursively (`-R`)."),
    noDereference: FIELDS.bool("Refuse to follow symlinks (`-h`)."),
    verbose: FIELDS.bool("Report every changed path (`-v`)."),
    changes: FIELDS.bool("Report only actual changes (`-c`)."),
    silent: FIELDS.bool("Suppress most errors (`-f`)."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const chmodTool: ToolSpec<Input> = {
  name: "chmod",
  description:
    "Change file modes with Linux `chmod` semantics (`-R`, `--reference`, `-v`, `-c`, `-f`). " +
    "Supports octal and symbolic modes.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: Input) : Promise<ToolResult> {
    if (input.mode === undefined && input.reference === undefined) {
      throw new FsError("mode or reference is required.", "invalid");
    }
    let referenceMode: number | undefined;
    if (input.reference !== undefined) {
      const reference: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
      await ctx.permission.assert([{ target: reference, boundary: ctx.sandbox.boundaryFor(reference.full, "file") }]);
      const referenceStats: Stats | BigIntStats = await ctx.sandbox.lstat(reference.full, input.reference);
      referenceMode = num(referenceStats.mode) & 0o7777;
    }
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
        if (await applyMode({ ctx, target: entry.target, input, referenceMode })) changed.push(entry.target.requested);
      }
    }
    return textResult(reportChanged(changed, input), { changed });
  },
};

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

/**
 * @param ctx -
 * @param requested -
 * @param input -
 * @returns
 */
async function modeTargets(ctx: RunContext, requested: string, input: Input): Promise<ModeTarget[]> {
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
 * Applies one mode change to a resolved target.
 *
 * @param change - Mode change fields.
 * @returns True when the mode was changed.
 */
async function entryStats(change: ModeChange): Promise<Stats | BigIntStats> {
  const { ctx, target, input } = change;
  return input.noDereference === true
    ? await ctx.sandbox.lstat(target.full, target.requested)
    : await ctx.sandbox.stat(target.full, target.requested);
}

/**
 * Resolves the target mode from a reference mode or the parsed mode string.
 *
 * @param stats - Current entry stats.
 * @param input - Tool input.
 * @param referenceMode - Mode taken from the reference file, if any.
 * @returns The requested mode bits.
 */
function nextModeFor(stats: Stats | BigIntStats, input: Input, referenceMode: number | undefined): number {
  return referenceMode ?? parseMode(
    String(input.mode),
    num(stats.mode) & 0o7777,
    stats.isDirectory(),
  );
}

/**
 * Applies one mode change to a resolved target.
 *
 * @param change - Mode change fields.
 * @returns True when the mode was changed.
 */
async function applyMode(change: ModeChange): Promise<boolean> {
  const { input, referenceMode, target } = change;
  const noDereference: boolean = input.noDereference === true;
  const stats: Stats | BigIntStats = await entryStats(change);
  if (noDereference && stats.isSymbolicLink()) {
    throw new FsError(`"${target.requested}" is a symlink; -h is not supported on this platform.`, "unsupported");
  }
  const nextMode: number = nextModeFor(stats, input, referenceMode);
  if (input.changes === true && (num(stats.mode) & 0o7777) === nextMode) return false;
  try {
    await fs.chmod(target.full, nextMode);
  } catch (error: unknown) {
    if (input.silent !== true) throw fromErrno(error);
  }
  return true;
}

/**
 * @param changed -
 * @param input -
 * @returns
 */
function reportChanged(changed: readonly string[], input: Input): string {
  if (input.verbose !== true && input.changes !== true) return "";
  return changed.map((item: string) : string => `mode of '${item}' changed`).join("\n");
}
