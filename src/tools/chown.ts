import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { resolveGid, resolveUid, walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const Schema: TObject<{ paths: TArray<TString>; user: TOptional<TString>; uid: TOptional<TInteger>; group: TOptional<TString>; gid: TOptional<TInteger>; recursive: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1, description: "Paths to change." }),
    user: Type.Optional(Type.String({ description: "New owner name or uid." })),
    uid: Type.Optional(Type.Integer({ minimum: 0, description: "New numeric owner uid." })),
    group: Type.Optional(Type.String({ description: "New group name or gid." })),
    gid: Type.Optional(Type.Integer({ minimum: 0, description: "New numeric group gid." })),
    recursive: Type.Optional(Type.Boolean({ description: "Descend into directories (`-R`)." })),
    noDereference: Type.Optional(Type.Boolean({ description: "Affect symlinks themselves (`-h`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface ChownOptions {
  readonly paths: string[];
  readonly recursive?: boolean;
  readonly noDereference?: boolean;
  readonly user?: string;
  readonly uid?: number;
  readonly group?: string;
  readonly gid?: number;
}

interface OwnedTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}

interface Ownership {
  readonly uid: number | undefined;
  readonly gid: number | undefined;
}

interface ChownEntry {
  readonly full: string;
  readonly requested: string;
  readonly outside: boolean;
  readonly directory: boolean;
}

export const chownTool: ToolSpec<Input> = {
  name: "chown",
  description:
    "Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is required.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { recursive?: boolean; noDereference?: boolean; user?: string; uid?: number; group?: string; gid?: number; paths: string[]; }) : Promise<ToolResult> {
    const ownership: Ownership = await resolveOwnership(input);
    const targets: OwnedTarget[] = await resolveTargets(ctx, input);
    const entries: ChownEntry[] = await collectEntries(
      ctx,
      targets,
      input,
    );
    await ctx.permission.assert(permissionEntries(ctx, entries));
    await mapLimit(
      entries,
      ctx.concurrency,
      (entry: ChownEntry) : Promise<void> => changeOwner(
        entry,
        ownership,
        input.noDereference === true,
      ),
      ctx.signal,
    );
    return textResult("", {
      changed: entries.length,
      uid: ownership.uid ?? null,
      gid: ownership.gid ?? null,
    });
  },
};

/**
 * @param {ChownOptions} input
 * @returns {Promise<Ownership>}
 */
async function resolveOwnership(input: ChownOptions): Promise<Ownership> {
  assertExclusive(
    input.user,
    input.uid,
    "user",
    "uid",
  );
  assertExclusive(
    input.group,
    input.gid,
    "group",
    "gid",
  );
  const uid: number | undefined = await resolveOne(
    input.uid,
    input.user,
    resolveUid,
  );
  const gid: number | undefined = await resolveOne(
    input.gid,
    input.group,
    resolveGid,
  );
  if (uid === undefined && gid === undefined) {
    throw new FsError("at least one of user or group is required.", "invalid");
  }
  return { uid, gid };
}

/**
 * @param {string | undefined} named
 * @param {number | undefined} numeric
 * @param {string} namedLabel
 * @param {string} numericLabel
 */
function assertExclusive(named: string | undefined, numeric: number | undefined, namedLabel: string, numericLabel: string): void {
  if (named !== undefined && numeric !== undefined) {
    throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, "invalid");
  }
}

/**
 * @param {number | undefined} numeric
 * @param {string | undefined} named
 * @param {(value: string) => Promise<number>} resolveName
 * @returns {Promise<number | undefined>}
 */
async function resolveOne(numeric: number | undefined, named: string | undefined, resolveName: (value: string) => Promise<number>): Promise<number | undefined> {
  if (numeric !== undefined) return numeric;
  return named === undefined ? undefined : await resolveName(named);
}

/**
 * @param {RunContext} ctx
 * @param {ChownOptions} input
 * @returns {Promise<OwnedTarget[]>}
 */
async function resolveTargets(ctx: RunContext, input: ChownOptions): Promise<OwnedTarget[]> {
  const targets: OwnedTarget[] = [];
  for (const requested of input.paths) {
    const target: ResolvedTarget = input.noDereference === true
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveFollow(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    targets.push({ requested, target });
  }
  return targets;
}

/**
 * @param {RunContext} ctx
 * @param {readonly OwnedTarget[]} targets
 * @param {ChownOptions} input
 * @returns {Promise<ChownEntry[]>}
 */
async function collectEntries(ctx: RunContext, targets: readonly OwnedTarget[], input: ChownOptions): Promise<ChownEntry[]> {
  const entries: ChownEntry[] = [];
  for (const { requested, target } of targets) {
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    entries.push({
      full: target.full,
      requested,
      outside: target.outside,
      directory: stats.isDirectory(),
    });
    if (input.recursive === true && stats.isDirectory()) {
      const walkEntries: WalkEntry[] = await walkAll(target.full, {
        recursive: true,
        includeHidden: true,
        concurrency: ctx.concurrency,
        signal: ctx.signal,
      });
      // Traversal symlinks are skipped: their targets were never resolved or gated.
      entries.push(...walkEntries
        .filter((entry: WalkEntry) : boolean => input.noDereference === true || !entry.stats.isSymbolicLink())
        .map((entry: WalkEntry) : ChownEntry => ({
          full: entry.path,
          requested: entry.path,
          outside: target.outside,
          directory: entry.stats.isDirectory(),
        })));
    }
  }
  return entries;
}

/**
 * @param {RunContext} ctx
 * @param {readonly ChownEntry[]} entries
 * @returns {{ target: ResolvedTarget; boundary: string }[]}
 */
function permissionEntries(ctx: RunContext, entries: readonly ChownEntry[]): { target: ResolvedTarget; boundary: string }[] {
  return entries.map((entry: ChownEntry) : { target: ResolvedTarget; boundary: string; } => ({
    target: {
      full: entry.full,
      outside: entry.outside,
      requested: entry.requested,
      realAncestor: entry.full,
    },
    boundary: ctx.sandbox.boundaryFor(entry.full, entry.directory ? "directory" : "file"),
  }));
}

/**
 * @param {ChownEntry} entry
 * @param {Ownership} ownership
 * @param {boolean} noDereference
 * @returns {Promise<void>}
 */
async function changeOwner(entry: ChownEntry, ownership: Ownership, noDereference: boolean): Promise<void> {
  try {
    const stats: Stats = await fs.lstat(entry.full);
    const nextUid: number = ownership.uid ?? stats.uid;
    const nextGid: number = ownership.gid ?? stats.gid;
    if (noDereference) await fs.lchown(
      entry.full,
      nextUid,
      nextGid,
    );
    else await fs.chown(
      entry.full,
      nextUid,
      nextGid,
    );
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}
