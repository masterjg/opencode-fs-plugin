import {
  applyOwnership,
  type ChownEntry,
  collectEntries,
  type OwnedTarget,
  type Ownership,
  permissionEntries,
} from './chown-ops.js';
import {
  closedObject,
  flagField,
  intField,
  mutationTool,
  stringField,
} from './cp.js';
import { ONE, ZERO } from '../core/numbers.js';
import { resolveGid, resolveUid } from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';

type Input = Static<typeof inputSchema>;
const noDereferenceField: TOptional<TBoolean> = typebox.optional(
  typebox.boolean({ description: 'Affect symlinks themselves (`-h`).' }),
);
const inputSchema: TObject<{
  gid: TOptional<TInteger>;
  group: TOptional<TString>;
  noDereference: TOptional<TBoolean>;
  paths: TArray<TString>;
  recursive: TOptional<TBoolean>;
  uid: TOptional<TInteger>;
  user: TOptional<TString>;
}> = closedObject({
  gid: intField('New numeric group gid.', ZERO),
  group: stringField('New group name or gid.'),
  noDereference: noDereferenceField,
  paths: typebox.array(typebox.string({ minLength: ONE }), { description: 'Paths to change.', minItems: ONE }),
  recursive: flagField('Descend into directories (`-R`).'),
  uid: intField('New numeric owner uid.', ZERO),
  user: stringField('New owner name or uid.'),
});

/** @param named - @param numeric - @param namedLabel - @param numericLabel - @returns */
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

/** @param numeric - @param named - @param resolveName - @returns */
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

/** @param input - @returns */
const resolveOwnership = async function resolveOwnership(input: DeepReadonly<Input>): Promise<Ownership> {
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

/**
 * Resolves one requested target for chown.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param noDereference - Whether to avoid following symlinks.
 * @returns The resolved target.
 */
const resolveTarget = async function resolveTarget(
  ctx: DeepReadonly<RunContext>,
  requested: string,
  noDereference: boolean,
): Promise<ResolvedTarget> {
  const target: ResolvedTarget = noDereference
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveFollow(requested);
  ctx.sandbox.assertSafeToDelete(target.full);
  return target;
};

/**
 * Resolves all requested chown targets.
 *
 * @param ctx - Run context.
 * @param paths - Requested paths.
 * @param noDereference - Whether to avoid following symlinks.
 * @returns Resolved owned targets.
 */
const ownedTargets = async (
  ctx: DeepReadonly<RunContext>,
  paths: DeepReadonly<readonly string[]>,
  noDereference: boolean,
): Promise<OwnedTarget[]> => {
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

const chownToolRun = async function chownToolRun(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<ToolResult> {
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
    changed: entries.length,
    gid: ownership.gid ?? null,
    uid: ownership.uid ?? null,
  });
};

export const chownTool: ToolSpec<Input> = mutationTool(
  'chown',
  'Change file owner and/or group by name or id (`-R`, `-h`). At least one of user or group is required.',
  inputSchema,
  chownToolRun,
);
