import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxRoots } from './sandbox-roots.js';

/** Lexical path operations shared by sandbox target resolution. */
export interface SandboxPathOperations {
  readonly absolute: (sandbox: Ro<SandboxRoots>, target: string) => string;
  readonly assertTarget: (target: string) => void;
  readonly boundary: (full: string, kind: 'file' | 'directory') => string;
  readonly contains: (sandbox: Ro<SandboxRoots>, candidate: string) => boolean;
  readonly resolvedTarget: (
    sandbox: Ro<SandboxRoots>,
    full: string,
    target: string,
    realAncestor: string,
    outside?: boolean,
  ) => ResolvedTarget;
}
