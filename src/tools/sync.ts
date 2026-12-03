import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import { fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { PermissionEntry } from "../core/permissions.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { closedObject, mutationTool } from "./cp.js";
import { permissionEntry } from "./rm.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TOptional<TArray<TString>>; }> = closedObject({
  paths: Type.Optional(
    Type.Array(Type.String({ minLength: 1 }), { description: "Files or directories to fsync. Default: ['.']." }),
  ),
});

interface SyncTarget {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const syncTool: ToolSpec<Input> = mutationTool("sync", "Flush file or directory data to disk with fsync. Defaults to the project root; Node has no global sync syscall.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const targets: SyncTarget[] = [];
  const requestedPaths: string[] = input.paths ?? ["."];
  for (const requested of requestedPaths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  const entries: PermissionEntry[] = targets.map(({ target }: SyncTarget) : PermissionEntry =>
    permissionEntry(ctx, target));
  await ctx.permission.assert(entries);
  await mapLimit(
    targets,
    ctx.concurrency,
    async ({ full }: SyncTarget) : Promise<void> => {
      let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
      try {
        handle = await fs.open(full, "r");
        await handle.sync();
      } catch (error: unknown) {
        throw fromErrno(error);
      } finally {
        if (handle) await handle.close();
      }
    },
    ctx.signal,
  );
  return textResult("", { synced: targets.length });
});
