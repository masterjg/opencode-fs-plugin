import * as path from 'node:path';
import { FsError } from '@/core/errors/fs-error.js';
import { LexicalSandboxPathOperations } from '@/core/sandbox/targets/lexical-sandbox-path-operations.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Roots as SandboxRoots } from '@/core/sandbox/workspace/roots.js';

const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  '/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var'.split(' '),
);

/**
 * Applies sandbox path containment, resource naming, and deletion policy.
 */
export class SandboxPathPolicy {
  private readonly criticalPaths: ReadonlySet<string> = CRITICAL_PATHS;

  private readonly nodePath: typeof path = path;

  private readonly pathOps: LexicalSandboxPathOperations = new LexicalSandboxPathOperations();

  /**
   * Asserts the safe to delete.
   *
   * @param root The sandbox root input.
   * @param full The full input.
   */
  public assertSafeToDelete(root: string, full: string): void {
    const resolved: string = this.nodePath.resolve(full);
    if (resolved === root) {
      throw new FsError(`Blocked: the sandbox root itself (${root}) cannot be removed.`, 'outside');
    }
    if (root.startsWith(resolved + this.nodePath.sep) || resolved === this.nodePath.parse(resolved).root) {
      throw new FsError(`Blocked: "${resolved}" is an ancestor of the sandbox root.`, 'outside');
    }
    if (this.criticalPaths.has(resolved)) {
      throw new FsError(`Blocked: refusing a destructive operation on "${resolved}".`, 'outside');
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
    return this.pathOps.boundary(full, kind);
  }

  /**
   * Handles the contains operation.
   *
   * @param sandbox The sandbox input.
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  public contains(sandbox: Ro<SandboxRoots>, candidate: string): boolean {
    return this.pathOps.contains(sandbox, candidate);
  }

  /**
   * Handles the resource operation.
   *
   * @param lexicalRoot The lexical root input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public resource(lexicalRoot: string, full: string): string {
    const rel: string = this.nodePath.relative(lexicalRoot, full);
    return (rel === '' ? '.' : rel).split(this.nodePath.sep).join('/');
  }
}
