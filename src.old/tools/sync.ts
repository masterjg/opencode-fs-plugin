import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { mutatingTool } from '../core/tool-spec.js';
import { optionalStringArray } from '../core/schema-fields.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { schemaObject } from '../core/schema-builder.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    paths: optionalStringArray('Files or directories to fsync. Default: [\'.\'].'),
  },
  { additionalProperties: false },
);
type SyncTarget = { full: string; requested: string }
  & { target: ResolvedTarget };
const collectSyncTargets = async function collectSyncTargets(ctx: Ctx, input: Ro<Input>): Promise<SyncTarget[]> {
  const targets: SyncTarget[] = [];
  const requestedPaths: readonly string[] = input.paths ?? ['.'];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    targets.push({ ...{ full: target.full, requested }, ...{ target } });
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
const runSync = async function runSync(ctx: Ctx, input: Ro<Input>): ToolPromise {
  const targets: SyncTarget[] = await collectSyncTargets(ctx, input);
  const entries: PermissionEntry[] = targets.map(
    ({ target }: Ro<SyncTarget>): PermissionEntry => permissionEntry(ctx, target),
  );
  await ctx.permission.assert(entries);
  await mapLimit(
    targets,
    ctx.concurrency,
    async ({ full }: Ro<SyncTarget>): Promise<void> => await syncFile(full),
    ctx.signal,
  );
  return textResult('', { synced: targets.length });
};
export const syncTool: ToolSpec<Input> = mutatingTool<Input>(
  'sync',
  'Flush file or directory data to disk with fsync. Defaults to the project root; Node has no global '
  + 'sync syscall.',
  [inputSchema, runSync],
);
