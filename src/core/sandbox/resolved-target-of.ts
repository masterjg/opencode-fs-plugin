import { isWithinRoot } from './is-within-root.js';
import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxRoots } from './sandbox-roots.js';

/** Builds a resolved target record with containment derived from its real ancestor. */
export const resolvedTargetOf = function resolvedTargetOf(
  sandbox: Ro<SandboxRoots>,
  full: string,
  target: string,
  realAncestor: string,
  outside: boolean = !isWithinRoot(sandbox, realAncestor),
): ResolvedTarget {
  return {
    full,
    outside,
    realAncestor,
    requested: target,
  };
};
