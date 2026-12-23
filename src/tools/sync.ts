import { closedObject, mutationTool } from './cp.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { ONE } from '../core/numbers.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ paths: TOptional<TArray<TString>> }> = closedObject({
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), {
      description: "Files or directories to fsync. Default: ['.'].",
    }),
  ),
});
interface SyncTarget {
  full: string;
  requested: string;
  target: ResolvedTarget;
}
const collectSyncTargets = async function collectSyncTargets(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<SyncTarget[]> {
  const targets: SyncTarget[] = [];
  const requestedPaths: readonly string[] = input.paths ?? ['.'];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    targets.push({
      full: target.full,
      requested,
      target,
    });
  });
  return targets;
};

const syncFile = async function syncFile(full: string): Promise<void> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    handle = await fs.open(full, 'r');
    await handle.sync();
  } catch (error: unknown) {
    throw fromErrno(error);
  } finally {
    if (typeof handle !== 'undefined') {
      await handle.close();
    }
  }
};

const runSync = async function runSync(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> {
  const targets: SyncTarget[] = await collectSyncTargets(ctx, input);
  const entries: PermissionEntry[] = targets.map(
    ({ target }: DeepReadonly<SyncTarget>): PermissionEntry => permissionEntry(ctx, target),
  );
  await ctx.permission.assert(entries);
  await mapLimit(
    targets,
    ctx.concurrency,
    async ({ full }: DeepReadonly<SyncTarget>): Promise<void> => await syncFile(full),
    ctx.signal,
  );
  return textResult('', { synced: targets.length });
};

export const syncTool: ToolSpec<Input> = mutationTool(
  'sync',
  'Flush file or directory data to disk with fsync. Defaults to the project root; Node has no global sync syscall.',
  inputSchema,
  runSync,
);
