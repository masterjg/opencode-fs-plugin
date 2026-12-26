import * as path from 'node:path';
import { FsError } from '../support/errors/fs-error.js';
import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxPathOperations } from './sandbox-path-operations.js';
import type { SandboxRoots } from './sandbox-roots.js';
import { ZERO } from '../support/numbers/zero.js';

const NUL_BYTE = '\0';

/** Default lexical path operations for sandbox target resolution. */
export class DefaultSandboxPathOperations implements SandboxPathOperations {
  private readonly nodePath: typeof path = path;

  private readonly nulByte: string = NUL_BYTE;

  private readonly zero: number = ZERO;

  public absolute(sandbox: Ro<SandboxRoots>, target: string): string {
    this.assertTarget(target);
    return this.nodePath.resolve(sandbox.root, target);
  }

  public assertTarget(target: string): void {
    if (target.length === this.zero) {
      throw new FsError('Target path is empty.', 'empty');
    }
    if (target.includes(this.nulByte)) {
      throw new FsError('Target path contains a NUL byte.', 'invalid');
    }
  }

  public boundary(full: string, kind: 'file' | 'directory'): string {
    if (kind === 'directory') {
      return full;
    }
    return this.nodePath.dirname(full);
  }

  public contains(sandbox: Ro<SandboxRoots>, candidate: string): boolean {
    const isRoot: boolean = candidate === sandbox.root;
    const isBelow: boolean = candidate.length > this.zero && candidate.startsWith(sandbox.rootSep);
    return isRoot || isBelow;
  }

  public resolvedTarget(
    sandbox: Ro<SandboxRoots>,
    full: string,
    target: string,
    realAncestor: string,
    outside?: boolean,
  ): ResolvedTarget {
    const isOutside: boolean = outside ?? !this.contains(sandbox, realAncestor);
    return {
      full,
      outside: isOutside,
      realAncestor,
      requested: target,
    };
  }
}
