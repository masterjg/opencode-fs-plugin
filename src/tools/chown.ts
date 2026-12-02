import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { resolveGid, resolveUid, walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";
import { closedObject, flagField, intField, mutationTool, stringField } from "./cp.js";

type Input = Static<typeof Schema>;

const noDereferenceField: TOptional<TBoolean> = Type.Optional(Type.Boolean({ description: "Affect symlinks themselves (`-h`)." }));

const Schema: TObject<{ paths: TArray<TString>; user: TOptional<TString>; uid: TOptional<TInteger>; group: TOptional<TString>; gid: TOptional<TInteger>; recursive: TOptional<TBoolean>; noDereference: TOptional<TBoolean>; }> = closedObject({
  paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1, description: "Paths to change." }),
  user: stringField("New owner name or uid."),
  uid: intField("New numeric owner uid.", 0),
  group: stringField("New group name or gid."),
  gid: intField("New numeric group gid.", 0),
  recursive: flagField("Descend into directories (`-R`)."),
  noDereference: noDereferenceField,
});

interface OwnedTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}

interface Ownership {
  readonly uid: number | undefined;
  readonly gid: number | undefined;
}

interface ChownEntry { readonly full: string; readonly requested: string; readonly outside: boolean; readonly directory: boolean; }

export const chownTool: ToolSpec<Input> = mutationTool("chown", "Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is required.", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  const ownership: Ownership = await resolveOwnership(input);
  const targets: OwnedTarget[] = [];
  for (const requested of input.paths) {
    const target: ResolvedTarget = input.noDereference === true
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveFollow(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    targets.push({ requested, target });
  }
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
});

/**
 * @param input -
 * @returns
 */
async function resolveOwnership(input: Input): Promise<Ownership> {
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
  const uid: number | undefined = await resolveOne(input.uid, input.user, resolveUid);
  const gid: number | undefined = await resolveOne(input.gid, input.group, resolveGid);
  if (uid === undefined && gid === undefined) {
    throw new FsError("at least one of user or group is required.", "invalid");
  }
  return { uid, gid };
}

/**
 * @param named -
 * @param numeric -
 * @param namedLabel -
 * @param numericLabel -
 */
function assertExclusive(named: string | undefined, numeric: number | undefined, namedLabel: string, numericLabel: string): void {
  if (named !== undefined && numeric !== undefined) {
    throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, "invalid");
  }
}

/**
 * @param numeric -
 * @param named -
 * @param resolveName -
 * @returns
 */
async function resolveOne(numeric: number | undefined, named: string | undefined, resolveName: (value: string) => Promise<number>): Promise<number | undefined> {
  if (numeric !== undefined) return numeric;
  return named === undefined ? undefined : await resolveName(named);
}

/**
 * @param ctx -
 * @param targets -
 * @param input -
 * @returns
 */
async function collectEntries(ctx: RunContext, targets: readonly OwnedTarget[], input: Input): Promise<ChownEntry[]> {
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
 * @param ctx -
 * @param entries -
 * @returns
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
 * @param entry -
 * @param ownership -
 * @param noDereference -
 * @returns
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
