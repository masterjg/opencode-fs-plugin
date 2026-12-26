import * as path from 'node:path';
import { assertTarget } from './assert-target.js';
import { createTarget } from './create-target.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Resolves a target that may not exist yet for creation. */
export const resolveForCreateTarget = async (context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> => {
  assertTarget(target);
  const abs: string = path.resolve(context.root, target);
  if (abs === context.root) {
    return resolvedTargetOf(
      context,
      context.root,
      target,
      context.root,
      false,
    );
  }
  return await createTarget(context, target);
};
