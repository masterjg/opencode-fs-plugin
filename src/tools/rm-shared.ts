import type { TArray, TString } from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { errnoCode } from '../core/errors.js';
import { ONE } from '../core/numbers.js';
import type { PathAction } from './rm-types.js';
import type { PermissionEntry } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import { typebox } from '../core/typebox.js';

/**
 * Builds a required or optional array of non-empty path strings.
 *
 * @param description - Schema description, or undefined to omit it.
 * @returns TypeBox array schema.
 */
export const pathList = function pathList(description?: string): TArray<TString> {
  return typebox.array(typebox.string({ minLength: ONE }), {
    minItems: ONE,
    ...typeof description === 'undefined' ? {} : { description },
  });
};

/**
 * Builds the permission entry for a target inside or outside the project.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param boundary - Boundary directory; defaults to the target itself.
 * @returns Permission entry.
 */
export const permissionEntry = function permissionEntry(
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  boundary: string = target.full,
): PermissionEntry {
  return {
    boundary,
    resource: ctx.sandbox.resource(target.full),
    target,
  };
};

/**
 * Runs an action for each path in order.
 *
 * @param paths - Requested paths.
 * @param action - Action for one path.
 * @returns Resolves once every action is done.
 */
export const eachPath = async function eachPath(paths: readonly string[], action: PathAction): Promise<void> {
  await eachSequential(paths.entries(), async ([index, requested]): Promise<void> => {
    await action(requested, index);
  });
};

/**
 * Formats report lines, suppressing them when verbose output is off.
 *
 * @param lines - Report lines.
 * @param verbose - Whether to include the lines.
 * @returns Joined report text.
 */
export const reportText = function reportText(lines: readonly string[], verbose: boolean = true): string {
  return verbose ? lines.join('\n') : '';
};

/**
 * Reports whether an errno denotes a non-empty directory.
 *
 * @param error - Thrown value.
 * @returns True for a non-empty directory errno.
 */
export const isNonEmpty = function isNonEmpty(error: unknown): boolean {
  const code: string | undefined = errnoCode(error);
  return code === 'ENOTEMPTY' || code === 'ENOTDIR' || code === 'EEXIST';
};

/**
 * Resolves and gates a path that is about to be created.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @returns Resolved target after permission approval.
 */
export const resolveCreate = async function resolveCreate(
  ctx: DeepReadonly<RunContext>,
  requested: string,
): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(requested);
  await ctx.permission.assert([permissionEntry(ctx, target)]);
  return target;
};
