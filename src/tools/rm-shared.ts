import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { errnoCode } from '../core/errors.js';
import type { PathAction } from './rm-types.js';
import type { PermissionEntry } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';

export const permissionEntry = function permissionEntry(
  ctx: Ctx,
  target: Ro<ResolvedTarget>,
  boundary: string = target.full,
): PermissionEntry {
  return { ...{ boundary, resource: ctx.sandbox.resource(target.full) }, ...{ target } };
};
export const eachPath = async function eachPath(paths: readonly string[], action: PathAction): Promise<void> {
  await eachSequential(paths.entries(), async ([index, requested]): Promise<void> => {
    await action(requested, index);
  });
};
export const reportText = function reportText(lines: readonly string[], verbose: boolean = true): string {
  return verbose ? lines.join('\n') : '';
};
export const isNonEmpty = function isNonEmpty(error: unknown): boolean {
  const code: string | undefined = errnoCode(error);
  return code === 'ENOTEMPTY' || code === 'ENOTDIR' || code === 'EEXIST';
};
export const resolveCreate = async function resolveCreate(ctx: Ctx, requested: string): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(requested);
  await ctx.permission.assert([permissionEntry(ctx, target)]);
  return target;
};
