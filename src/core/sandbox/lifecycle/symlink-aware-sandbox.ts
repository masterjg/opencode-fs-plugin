import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import { ErrorMappingMetadataReader } from '@/core/sandbox/targets/error-mapping-metadata-reader.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { LexicalSandboxPathOperations } from '@/core/sandbox/targets/lexical-sandbox-path-operations.js';
import { RealpathExistingAncestorResolver } from '@/core/sandbox/targets/realpath-existing-ancestor-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';
import { SandboxMetadataAccess } from '@/core/sandbox/lifecycle/sandbox-metadata-access.js';
import { SandboxPathPolicy } from '@/core/sandbox/lifecycle/sandbox-path-policy.js';
import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';
import { SymlinkAwareTargetResolver } from '@/core/sandbox/targets/symlink-aware-target-resolver.js';

/**
 * Symlink-aware sandbox enforcing lexical and realpath containment.
 */
export class SymlinkAwareSandbox implements Sandbox {
  public readonly lexicalRoot: string;

  public readonly root: string;

  public readonly rootSep: string;

  private readonly access: SandboxMetadataAccess;

  private readonly context: Ro<SandboxContext>;

  private readonly pathPolicy: SandboxPathPolicy = new SandboxPathPolicy();

  private readonly targetResolver: SymlinkAwareTargetResolver;

  /**
   * Creates the symlink aware sandbox instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   * @param root The root input.
   * @param lexicalRoot The lexical root input.
   */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer, root: string, lexicalRoot: string) {
    this.lexicalRoot = lexicalRoot;
    this.root = root;
    this.rootSep = root.endsWith(path.sep) ? root : root + path.sep;
    this.context = {
      errors,
      lexicalRoot,
      root,
      rootSep: this.rootSep,
      runtime,
    };
    const metadataReader: ErrorMappingMetadataReader = new ErrorMappingMetadataReader(errors);
    this.access = new SandboxMetadataAccess(this.context, metadataReader);
    this.targetResolver = new SymlinkAwareTargetResolver(
      new LexicalSandboxPathOperations(),
      new RealpathExistingAncestorResolver(),
      metadataReader,
    );
  }

  /**
   * Asserts the safe to delete.
   *
   * @param full The full input.
   */
  public assertSafeToDelete(full: string): void {
    this.pathPolicy.assertSafeToDelete(this.root, full);
  }

  /**
   * Handles the boundary for operation.
   *
   * @param full The full input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  public boundaryFor(full: string, kind: 'file' | 'directory'): string {
    return this.pathPolicy.boundary(full, kind);
  }

  /**
   * Handles the exists operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async exists(full: string): Promise<boolean> {
    return await this.access.exists(full);
  }

  /**
   * Checks the within condition.
   *
   * @param candidate The candidate input.
   * @returns The resulting value.
   */
  public isWithin(candidate: string): boolean {
    return this.pathPolicy.contains(this, candidate);
  }

  /**
   * Handles the lstat operation.
   *
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async lstat(full: string, label?: string): Promise<Stats> {
    return await this.access.lstat(full, label);
  }

  /**
   * Handles the readdir operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async readdir(full: string): Promise<Dirent[]> {
    return await this.access.readdir(full);
  }

  /**
   * Resolves the existing.
   *
   * @param target The target input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async resolveExisting(target: string, options: Ro<SandboxResolveOptions> = {}): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveExisting(
      this.context,
      target,
      options,
    );
  }

  /**
   * Resolves the follow.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveFollow(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveFollow(this.context, target);
  }

  /**
   * Resolves the for create.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForCreate(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveForCreate(this.context, target);
  }

  /**
   * Resolves the for write.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForWrite(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveForWrite(this.context, target);
  }

  /**
   * Resolves the parent.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveParent(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveParent(this.context, target);
  }

  /**
   * Handles the resource operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public resource(full: string): string {
    return this.pathPolicy.resource(this.lexicalRoot, full);
  }

  /**
   * Handles the stat operation.
   *
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public async stat(full: string, label?: string): Promise<Stats> {
    return await this.access.stat(full, label);
  }
}
