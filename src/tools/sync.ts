import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
paths:s[]?
`;
type InputSchemaInput = Extract<Exclude<Extract<SchemaInput<InputSchemaSpec>, unknown>, never>, unknown>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7InBhdGhzIjp7ImRlc2Ny
  aXB0aW9uIjoiRmlsZXMgb3IgZGlyZWN0b3JpZXMgdG8gZnN5bmMuIERlZmF1bHQ6IFsnLiddLiIsInR5cGUiOiJhcnJheSIsIml0
  ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fX19
`);
type SyncTarget = { full: string; requested: string }
  & { target: ResolvedTarget };
const collectSyncTargets = async function collectSyncTargets(ctx: Ctx, input: Ro<Input>): Promise<SyncTarget[]> {
  const targets: SyncTarget[] = [];
  const requestedPaths: readonly string[] = input.paths ?? ['.'];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    targets.push({ ...{ full: target.full, requested }, ...{ target } });
  });
  return mk(targets, /mnr/u);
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
const runSync = async function runSync(ctx: Ctx, input: Ro<Input>): Exclude<Extract<ToolPromise, unknown>, never> {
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
  return mk(textResult('', { synced: targets.length }), /mmc/u);
};
const SYNC_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkZsdXNoIGZpbGUgb3IgZGlyZWN0b3J5IGRhdGEgdG8gZGlzayB3aXRoIGZzeW5jLiBEZWZhdWx0cyB0
  byB0aGUgcHJvamVjdCByb290OyBOb2RlIGhhcyBubyBnbG9iYWwgc3luYyBzeXNjYWxsLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUi
  OiJzeW5jIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const syncTool: ToolSpec<Input> = toolSpec<Input>(SYNC_META, [inputSchema, runSync]);
