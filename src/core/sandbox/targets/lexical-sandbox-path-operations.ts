import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Roots as SandboxRoots } from '@/core/sandbox/workspace/roots.js';

const NUL_BYTE = '\0';

/**
 * Lexical path operations for sandbox target resolution.
 */
export class LexicalSandboxPathOperations {
  private readonly emptyLength: number = CollectionSizes.empty;

  private readonly nodePath: typeof path = path;

  private readonly nulByte: string = NUL_BYTE;

  /**
   * Handles the absolute operation.
   *
   * @param sandbox The sandbox input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public absolute(sandbox: Ro<SandboxRoots>, target: string): string {
    this.assertTarget(target);
    return this.nodePath.resolve(sandbox.root, target);
  }

  /**
   * Asserts the target.
   *
   * @param target The target input.
   */
  public assertTarget(target: string): void {
    if (target.length === CollectionSizes.empty) {
      throw new FsError('Target path is empty.', 'empty');
    }
    if (target.includes(this.nulByte)) {
      throw new FsError('Target path contains a NUL byte.', 'invalid');
    }
  }

  /**
   * Handles the boundary operation.
   *
   * @param full The full input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  public boundary(full: string, kind: 'file' | 'directory'): string {
    if (kind === 'directory') {
      return full;
    }
    return this.nodePath.dirname(full);
  }

  /**
   * Handles the contains operation.
   *
   * @param sandbox The sandbox input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  public contains(sandbox: Ro<SandboxRoots>, candidate: string): boolean {
    const isRoot: boolean = candidate === sandbox.root;
    const isBelow: boolean = candidate.length > this.emptyLength
      && candidate.startsWith(sandbox.rootSep);
    return isRoot || isBelow;
  }

  /**
   * Handles the resolved target operation.
   *
   * @param sandbox The sandbox input.
   * @param full The full input.
   * @param target The target input.
   * @param realAncestor The real ancestor input.
   * @param outside The outside input.
   * @returns The resulting value.
   */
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
