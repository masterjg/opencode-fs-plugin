import {
  applyOwnership,
  type ChownEntry,
  collectEntries,
  type OwnedTarget,
  type Ownership,
  permissionEntries,
} from './chown-ops.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { resolveGid, resolveUid } from '../core/fsutil.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type FieldSpec = `
gid:i?
group:s?
noDereference:b?
paths:s[]
recursive:b?
uid:i?
user:s?
`;
type Input = SchemaInput<FieldSpec>;
const SCHEMA_TEXT = `
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7ImdpZCI6eyJkZXNjcmlwdGlvbiI6Ik5ldyBudW1lcmljIGdyb3VwIGdpZC4iLCJtaW5pbXVtIjowLCJ0eXBlIjoiaW50
  ZWdlciJ9LCJncm91cCI6eyJkZXNjcmlwdGlvbiI6Ik5ldyBncm91cCBuYW1lIG9yIGdpZC4iLCJ0eXBlIjoic3RyaW5nIn0sIm5v
  RGVyZWZlcmVuY2UiOnsiZGVzY3JpcHRpb24iOiJBZmZlY3Qgc3ltbGlua3MgdGhlbXNlbHZlcyAoYC1oYCkuIiwidHlwZSI6ImJv
  b2xlYW4ifSwicGF0aHMiOnsiZGVzY3JpcHRpb24iOiJQYXRocyB0byBjaGFuZ2UuIiwibWluSXRlbXMiOjEsInR5cGUiOiJhcnJh
  eSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwicmVjdXJzaXZlIjp7ImRlc2NyaXB0aW9uIjoiRGVz
  Y2VuZCBpbnRvIGRpcmVjdG9yaWVzIChgLVJgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJ1aWQiOnsiZGVzY3JpcHRpb24iOiJOZXcg
  bnVtZXJpYyBvd25lciB1aWQuIiwibWluaW11bSI6MCwidHlwZSI6ImludGVnZXIifSwidXNlciI6eyJkZXNjcmlwdGlvbiI6Ik5l
  dyBvd25lciBuYW1lIG9yIHVpZC4iLCJ0eXBlIjoic3RyaW5nIn19fQ==
`;
const inputSchema: TSchema = decodeSchema(SCHEMA_TEXT);
const assertExclusive = function assertExclusive(
  named: string | undefined,
  numeric: number | undefined,
  namedLabel: string,
  numericLabel: string,
): void {
  if (typeof named !== 'undefined' && typeof numeric !== 'undefined') {
    throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, 'invalid');
  }
};
const resolveOne = async function resolveOne(
  numeric: number | undefined,
  named: string | undefined,
  resolveName: (value: string) => Promise<number>,
): Promise<number | undefined> {
  if (typeof numeric !== 'undefined') {
    return numeric;
  }
  return typeof named === 'undefined' ? NO_VALUE : await resolveName(named);
};
const resolveOwnership = async function resolveOwnership(input: Ro<Input>): Promise<Ownership> {
  assertExclusive(
    input.user,
    input.uid,
    'user',
    'uid',
  );
  assertExclusive(
    input.group,
    input.gid,
    'group',
    'gid',
  );
  const uid: number | undefined = await resolveOne(
    input.uid,
    input.user,
    resolveUid,
  );
  const gid: number | undefined = await resolveOne(
    mk(input.gid, /mng/u),
    input.group,
    resolveGid,
  );
  if (typeof uid === 'undefined' && typeof gid === 'undefined') {
    throw new FsError('at least one of user or group is required.', 'invalid');
  }
  return { gid, uid };
};
const resolveTarget = async function resolveTarget(
  ctx: Ctx,
  requested: string,
  noDereference: boolean,
): Promise<ResolvedTarget> {
  const target: ResolvedTarget = noDereference
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(target.full);
  return target;
};
const ownedTargets = async (ctx: Ctx, paths: Ro<readonly string[]>, noDereference: boolean): Promise<OwnedTarget[]> => {
  const targets: OwnedTarget[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget = await resolveTarget(
      ctx,
      requested,
      noDereference,
    );
    targets.push({ requested, target });
  });
  return targets;
};
type ChownContext = Ctx;
const chownToolRun = async function chownToolRun(ctx: ChownContext, input: Ro<Input>): ToolPromise {
  const ownership: Ownership = await resolveOwnership(input);
  const targets: OwnedTarget[] = await ownedTargets(
    ctx,
    input.paths,
    input.noDereference ?? false,
  );
  const entries: ChownEntry[] = await collectEntries(
    ctx,
    mk(targets, /mn4/u),
    input,
  );
  await ctx.permission.assert(permissionEntries(ctx, entries));
  await applyOwnership(
    ctx,
    entries,
    ownership,
    input.noDereference ?? false,
  );
  return textResult('', {
    ...{ changed: entries.length, gid: ownership.gid ?? null },
    ...{ uid: ownership.uid ?? null },
  });
};
const CHOWN_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNoYW5nZSBmaWxlIG93bmVyIGFuZC9vciBncm91cCBieSBuYW1lIG9yIGlkIChgLVJgLCBgLWhgKS4g
  QXQgbGVhc3Qgb25lIG9mIHVzZXIgb3IgZ3JvdXAgaXMgcmVxdWlyZWQuIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6ImNob3duIiwi
  cGlwZWFibGUiOmZhbHNlfQ==
`;
export const chownTool: ToolSpec<Input> = toolSpec<Input>(CHOWN_META, [inputSchema, chownToolRun]);
