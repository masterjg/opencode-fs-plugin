import * as path from 'node:path';
import { absoluteFor } from './absolute-for.js';
import { deepestExistingAncestor } from './deepest-existing-ancestor.js';
import { FsError } from '../support/errors/fs-error.js';
import { readStats } from './read-stats.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { ResolveOptions } from './resolve-options.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Resolves an existing target without following its final symlink. */
export const resolveExistingTarget = async (
  context: Ro<SandboxContext>,
  target: string,
  options: Ro<ResolveOptions>,
): Promise<ResolvedTarget> => {
  const abs: string = absoluteFor(context, target);
  if (!(options.allowRoot ?? false) && abs === context.root) {
    throw new FsError(`Blocked: the sandbox root itself (${context.root}) is a hard stop.`, 'outside');
  }
  await readStats(
    context.errors,
    async (pathTarget: string): Promise<unknown> => await context.runtime.fs.lstat(pathTarget),
    abs,
    target,
  );
  const { real } = await deepestExistingAncestor(context, path.dirname(abs));
  return resolvedTargetOf(
    context,
    abs,
    target,
    real,
  );
};
