import type { BigIntStats, Stats } from "node:fs";
import { closedObject, flagField, intField, mutationTool, stringField } from "./cp.js";
import { fromErrno, FsError } from "../core/errors.js";
import { ONE, ZERO } from "../core/numbers.js";
import { resolveGid, resolveUid, walkAll, type WalkEntry } from "../core/fsutil.js";
import { type RunContext, textResult, type ToolResult, type ToolSpec } from "../core/types.js";
import type { Static, TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { mapLimit } from "../core/parallel.js";
import { NO_VALUE } from "../core/absent.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { typebox } from "../core/typebox.js";
type Input = Static<typeof inputSchema>;
const noDereferenceField: ((TOptional<TBoolean>)) = typebox.optional(typebox.boolean({ description: ("Affect symlinks themselves (`-h`).") }));
const inputSchema: ((TObject<{ gid: ((TOptional<TInteger>)); group: ((TOptional<TString>)); noDereference: ((TOptional<TBoolean>)); paths: ((TArray<TString>)); recursive: ((TOptional<TBoolean>)); uid: ((TOptional<TInteger>)); user: ((TOptional<TString>)); }>)) = closedObject({
  gid: (intField("New numeric group gid.", ZERO)),
  group: (stringField("New group name or gid.")),
  noDereference: (noDereferenceField),
  paths: (typebox.array(typebox.string({ minLength: (ONE) }), { description: ("Paths to change."), minItems: (ONE) })),
  recursive: (flagField("Descend into directories (`-R`).")),
  uid: (intField("New numeric owner uid.", ZERO)),
  user: (stringField("New owner name or uid.")),
});
interface OwnedTarget {
  readonly requested: ((string));
  readonly target: ((ResolvedTarget));
}
interface Ownership {
  readonly gid: ((number | undefined));
  readonly uid: ((number | undefined));
}
interface ChownEntry { readonly directory: ((boolean)); readonly full: ((string)); readonly outside: ((boolean)); readonly requested: ((string)); }
/**
 * @param named -
 * @param numeric -
 * @param namedLabel -
 * @param numericLabel -
 */
const assertExclusive = function assertExclusive(named: (string | undefined), numeric: (number | undefined), namedLabel: (string), numericLabel: (string)): ((void)) {
  if (typeof named !== "undefined" && typeof numeric !== "undefined") {
    throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, "invalid");
  }
};
/**
 * @param numeric -
 * @param named -
 * @param resolveName -
 * @returns
 */
const resolveOne = async function resolveOne(numeric: (number | undefined), named: (string | undefined), resolveName: ((value: (string)) => ((Promise<number>)))): ((Promise<number | undefined>)) {
  if (typeof numeric !== "undefined") {return numeric;}
  return typeof named === "undefined" ? NO_VALUE : await resolveName(named);
};
/**
 * @param input -
 * @returns
 */
const resolveOwnership = async function resolveOwnership(input: (DeepReadonly<Input>)): ((Promise<Ownership>)) {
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
  const uid: ((number | undefined)) = await resolveOne(input.uid, input.user, resolveUid);
  const gid: ((number | undefined)) = await resolveOne(input.gid, input.group, resolveGid);
  if (typeof uid === "undefined" && typeof gid === "undefined") {
    throw new FsError("at least one of user or group is required.", "invalid");
  }
  return { gid, uid };
};
/**
 * @param ctx -
 * @param targets -
 * @param input -
 * @returns
 */
const collectEntries = async function collectEntries(ctx: (DeepReadonly<RunContext>), targets: (DeepReadonly<readonly OwnedTarget[]>), input: (DeepReadonly<Input>)): ((Promise<ChownEntry[]>)) {
  const entries: ((ChownEntry[])) = [];
  await eachSequential(targets, async ({ requested, target }): ((Promise<void>)) => {
    const stats: ((Stats | BigIntStats)) = await ctx.sandbox.lstat(target.full, requested);
    entries.push({
      directory: (stats.isDirectory()),
      full: (target.full),
      outside: (target.outside),
      requested,
    });
    if ((input.recursive ?? false) && stats.isDirectory()) {
      const walkEntries: ((WalkEntry[])) = await walkAll(target.full, {
        concurrency: (ctx.concurrency),
        includeHidden: (true),
        recursive: (true),
        signal: (ctx.signal),
      });
      // Traversal symlinks are skipped: their targets were never resolved or gated.
      entries.push(...walkEntries
        .filter((entry: (DeepReadonly<WalkEntry>)) : ((boolean)) => (input.noDereference ?? false) || !entry.stats.isSymbolicLink())
        .map((entry: (DeepReadonly<WalkEntry>)) : ((ChownEntry)) => ({
          directory: (entry.stats.isDirectory()),
          full: (entry.path),
          outside: (target.outside),
          requested: (entry.path),
        })));
    }
  });
  return entries;
};
/**
 * @param ctx -
 * @param entries -
 * @returns
 */
const permissionEntries = function permissionEntries(ctx: (DeepReadonly<RunContext>), entries: (readonly ChownEntry[])): (({ boundary: ((string)) ;target: ((ResolvedTarget)); }[])) {
  return entries.map((entry: (ChownEntry)) : (({ boundary: ((string)); target: ((ResolvedTarget)); })) => ({
    boundary: (ctx.sandbox.boundaryFor(entry.full, entry.directory ? "directory" : "file")),
    target: ({
      full: (entry.full),
      outside: (entry.outside),
      realAncestor: (entry.full),
      requested: (entry.requested),
    }),
  }));
};
/**
 * @param entry -
 * @param ownership -
 * @param noDereference -
 * @returns
 */
const changeOwner = async function changeOwner(entry: (ChownEntry), ownership: (Ownership), noDereference: (boolean)): ((Promise<void>)) {
  try {
    const stats: ((Stats)) = await fs.lstat(entry.full);
    const nextUid: ((number)) = ownership.uid ?? stats.uid;
    const nextGid: ((number)) = ownership.gid ?? stats.gid;
    if (noDereference) {await fs.lchown(
      entry.full,
      nextUid,
      nextGid,
    );}
    else {await fs.chown(
      entry.full,
      nextUid,
      nextGid,
    );}
  } catch (error: ((unknown))) {
    throw fromErrno(error);
  }
};
const resolveTarget = async function resolveTarget(ctx: (DeepReadonly<RunContext>), requested: (string), noDereference: (boolean)): ((Promise<ResolvedTarget>)) {
  const target: ((ResolvedTarget)) = noDereference
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(target.full);
  return target;
};

const chownToolRun = async function chownToolRun(ctx: (DeepReadonly<RunContext>), input: (DeepReadonly<Input>)): ((Promise<ToolResult>)) {
  const ownership: ((Ownership)) = await resolveOwnership(input);
  const targets: ((OwnedTarget[])) = [];
  await eachSequential(input.paths, async (requested): ((Promise<void>)) => {
    const target: ((ResolvedTarget)) = await resolveTarget(ctx, requested, input.noDereference ?? false);
    targets.push({ requested, target });
  });
  const entries: ((ChownEntry[])) = await collectEntries(ctx, targets, input);
  await ctx.permission.assert(permissionEntries(ctx, entries));
  await mapLimit(
    entries,
    ctx.concurrency,
    async (entry: (ChownEntry)) : ((Promise<void>)) => await changeOwner(entry, ownership, input.noDereference ?? false),
    ctx.signal,
  );
  return textResult("", {
    changed: (entries.length),
    gid: (ownership.gid ?? null),
    uid: (ownership.uid ?? null),
  });
};

export const chownTool: ((ToolSpec<Input>)) = mutationTool("chown", "Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is required.", inputSchema, chownToolRun);