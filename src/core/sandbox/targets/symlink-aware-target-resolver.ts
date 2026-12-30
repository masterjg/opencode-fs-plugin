import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { ErrorMappingMetadataReader } from '@/core/sandbox/targets/error-mapping-metadata-reader.js';
import type { ExistingAncestor } from '@/core/sandbox/targets/existing-ancestor.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { LexicalSandboxPathOperations } from '@/core/sandbox/targets/lexical-sandbox-path-operations.js';
import type { RealpathExistingAncestorResolver } from '@/core/sandbox/targets/realpath-existing-ancestor-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';
import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';
import { SymlinkAwareWriteResolver } from '@/core/sandbox/targets/symlink-aware-write-resolver.js';

/**
 * Symlink-aware target resolver using injected path and metadata services.
 */
export class SymlinkAwareTargetResolver {
  private readonly ancestors: RealpathExistingAncestorResolver;

  private readonly metadata: ErrorMappingMetadataReader;

  private readonly pathOps: LexicalSandboxPathOperations;

  private readonly writeResolver: SymlinkAwareWriteResolver;

  /**
   * Creates the symlink aware target resolver instance.
   *
   * @param pathOps The path ops input.
   * @param ancestors The ancestors input.
   * @param metadata The metadata input.
   */
  public constructor(
    pathOps: LexicalSandboxPathOperations,
    ancestors: RealpathExistingAncestorResolver,
    metadata: ErrorMappingMetadataReader,
  ) {
    this.ancestors = ancestors;
    this.metadata = metadata;
    this.pathOps = pathOps;
    this.writeResolver = new SymlinkAwareWriteResolver({
      ancestors,
      metadata,
      pathOps,
    });
  }

  /**
   * Resolves the existing.
   *
   * @param context The context input.
   * @param target The target input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async resolveExisting(
    context: Ro<SandboxContext>,
    target: string,
    options: Ro<SandboxResolveOptions> = {},
  ): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    if (!(options.allowRoot ?? false) && abs === context.root) {
      throw new FsError(`Blocked: the sandbox root itself (${context.root}) is a hard stop.`, 'outside');
    }
    await this.metadata.read(
      async (pathTarget: string): Promise<unknown> => await context.runtime.fs.lstat(pathTarget),
      abs,
      target,
    );
    const { real }: ExistingAncestor = await this.ancestors.resolve(context, path.dirname(abs));
    return this.pathOps.resolvedTarget(
      context,
      abs,
      target,
      real,
    );
  }

  /**
   * Resolves the follow.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveFollow(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    const real: string = await this.metadata.read(
      async (pathTarget: string): Promise<string> => await context.runtime.fs.realpath(pathTarget),
      abs,
      target,
    );
    return this.pathOps.resolvedTarget(
      context,
      real,
      target,
      real,
    );
  }

  /**
   * Resolves the for create.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForCreate(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    return await this.writeResolver.resolveForCreate(context, target);
  }

  /**
   * Resolves the for write.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForWrite(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    return await this.writeResolver.resolveForWrite(context, target);
  }

  /**
   * Resolves the parent.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveParent(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    const { real, tail }: ExistingAncestor = await this.ancestors.resolve(context, path.dirname(abs));
    return this.pathOps.resolvedTarget(
      context,
      tail.length > CollectionSizes.empty ? path.join(real, ...tail) : real,
      target,
      real,
    );
  }
}
