import * as path from 'node:path';
import { absoluteFor } from './absolute-for.js';
import { deepestExistingAncestor } from './deepest-existing-ancestor.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';
import { ZERO } from '../support/numbers/zero.js';

/** Resolves the parent directory for a replacement target. */
export const resolveParentTarget = async (context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> => {
  const abs: string = absoluteFor(context, target);
  const { real, tail } = await deepestExistingAncestor(context, path.dirname(abs));
  const parent: string = tail.length > ZERO ? path.join(real, ...tail) : real;
  return resolvedTargetOf(
    context,
    parent,
    target,
    real,
  );
};
