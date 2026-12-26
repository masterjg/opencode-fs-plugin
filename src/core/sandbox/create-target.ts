import * as path from 'node:path';
import { assertTarget } from './assert-target.js';
import { deepestExistingAncestor } from './deepest-existing-ancestor.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Resolves a create target through its deepest existing ancestor. */
export const createTarget = async (context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> => {
  assertTarget(target);
  const abs: string = path.resolve(context.root, target);
  const { real, tail } = await deepestExistingAncestor(context, path.dirname(abs));
  const full: string = path.join(
    real,
    ...tail,
    path.basename(abs),
  );
  return resolvedTargetOf(
    context,
    full,
    target,
    real,
  );
};
