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
import { ONE, ZERO } from '../core/numbers.js';
import { resolveGid, resolveUid } from '../core/fsutil.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mutatingTool } from '../core/tool-spec.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    gid: schemaOptional(schemaInteger({ description: 'New numeric group gid.', minimum: ZERO })),
    group: schemaOptional(schemaString({ description: 'New group name or gid.' })),
    noDereference: schemaOptional(schemaBoolean({ description: 'Affect symlinks themselves (`-h`).' })),
    paths: schemaArray(schemaString({ minLength: ONE }), { description: 'Paths to change.', minItems: ONE }),
    recursive: schemaOptional(schemaBoolean({ description: 'Descend into directories (`-R`).' })),
    uid: schemaOptional(schemaInteger({ description: 'New numeric owner uid.', minimum: ZERO })),
    user: schemaOptional(schemaString({ description: 'New owner name or uid.' })),
  },
  { additionalProperties: false },
);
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
    input.gid,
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
    targets,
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
export const chownTool: ToolSpec<Input> = mutatingTool<Input>(
  'chown',
  'Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is '
  + 'required.',
  [inputSchema, chownToolRun],
);
