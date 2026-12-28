import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';
import type { SandboxResolveOptions } from './sandbox-resolve-options.js';

/** Resolves caller targets within a sandbox. */
export interface SandboxTargetResolver {
  readonly resolveExisting: (
    context: Ro<SandboxContext>,
    target: string,
    options?: Ro<SandboxResolveOptions>,
  ) => Promise<ResolvedTarget>;
  readonly resolveFollow: (context: Ro<SandboxContext>, target: string) => Promise<ResolvedTarget>;
  readonly resolveForCreate: (context: Ro<SandboxContext>, target: string) => Promise<ResolvedTarget>;
  readonly resolveForWrite: (context: Ro<SandboxContext>, target: string) => Promise<ResolvedTarget>;
  readonly resolveParent: (context: Ro<SandboxContext>, target: string) => Promise<ResolvedTarget>;
}
