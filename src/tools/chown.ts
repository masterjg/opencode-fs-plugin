/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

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

export const chownTool: ToolSpec<Input> = {
  name: "chown",
  description:
    "Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is required.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { recursive?: boolean; noDereference?: boolean; user?: string; uid?: number; group?: string; gid?: number; paths: string[]; }) : Promise<ToolResult> {
    if (input.user !== undefined && input.uid !== undefined) {
      throw new FsError("user and uid are mutually exclusive.", "invalid");
    }
    if (input.group !== undefined && input.gid !== undefined) {
      throw new FsError("group and gid are mutually exclusive.", "invalid");
    }
    const uid: number | undefined = input.uid ?? (input.user === undefined ? undefined : await resolveUid(input.user));
    const gid: number | undefined = input.gid ?? (input.group === undefined ? undefined : await resolveGid(input.group));
    if (uid === undefined && gid === undefined) {
      throw new FsError("at least one of user or group is required.", "invalid");
    }

    const targets: Array<{ requested: string; target: ResolvedTarget }> = [];
    for (const requested of (((input.paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = input.noDereference === true
        ? await ctx.sandbox.resolveForCreate(requested)
        : await ctx.sandbox.resolveFollow(requested);
      ctx.sandbox.assertSafeToDelete(target.full);
      targets.push({ requested, target });
    }
    const entries: Array<{ full: string; requested: string; outside: boolean; directory: boolean }> = [];
    for (const { requested, target } of (((targets as unknown as Iterable<{ requested: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; target: ResolvedTarget; }>)) {
      const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
      entries.push({ full: target.full, requested, outside: target.outside, directory: stats.isDirectory() });
      if (input.recursive === true && stats.isDirectory()) {
        for (const entry of (((await walkAll(target.full, {
          recursive: true,
          includeHidden: true,
          concurrency: ctx.concurrency,
          signal: ctx.signal,
        }) as unknown as Iterable<WalkEntry>) as unknown as Iterable<WalkEntry>) as unknown as Iterable<WalkEntry>)) {
          // Traversal symlinks are skipped: their targets were never resolved or gated.
          if (input.noDereference !== true && entry.stats.isSymbolicLink()) continue;
          entries.push({
            full: entry.path,
            requested: entry.path,
            outside: target.outside,
            directory: entry.stats.isDirectory(),
          });
        }
      }
    }
    await ctx.permission.assert(entries.map((entry: { full: string; requested: string; outside: boolean; directory: boolean; }) : { target: { full: string; outside: boolean; requested: string; realAncestor: string; }; boundary: string; } => ({
      target: { full: entry.full, outside: entry.outside, requested: entry.requested, realAncestor: entry.full },
      boundary: ctx.sandbox.boundaryFor(entry.full, entry.directory ? "directory" : "file"),
    })));

    await mapLimit(
            entries,
            ctx.concurrency,
            async (entry: { full: string; requested: string; outside: boolean; directory: boolean; }) : Promise<void> => {
      try {
        const stats: Stats = await fs.lstat(entry.full);
        const nextUid: number = uid ?? Number(stats.uid);
        const nextGid: number = gid ?? Number(stats.gid);
        if (input.noDereference === true) await fs.lchown(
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
        /* v8 ignore next -- chown failures are permission-dependent */
        throw fromErrno(error);
      }
    },
            ctx.signal,
          );
    return textResult("", { changed: entries.length, uid: uid ?? null, gid: gid ?? null });
  },
};
