import type { ExistingAncestor } from './existing-ancestor.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';

/** Finds the deepest existing ancestor of a sandbox path. */
export interface ExistingAncestorResolver {
  readonly resolve: (
    context: Ro<SandboxContext>,
    absolutePath: string,
  ) => Promise<ExistingAncestor>;
}
