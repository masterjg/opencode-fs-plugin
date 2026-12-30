import * as path from 'node:path';
import type { ErrorMappingMetadataReader } from '@/core/sandbox/targets/error-mapping-metadata-reader.js';
import type { ExistingAncestor } from '@/core/sandbox/targets/existing-ancestor.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { LexicalSandboxPathOperations } from '@/core/sandbox/targets/lexical-sandbox-path-operations.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { RealpathExistingAncestorResolver } from '@/core/sandbox/targets/realpath-existing-ancestor-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';
import type { WriteState } from '@/core/sandbox/lifecycle/write-state.js';

const MAX_SYMLINK_HOPS = 40;

interface ResolverDependencies {
  readonly ancestors: RealpathExistingAncestorResolver;
  readonly metadata: ErrorMappingMetadataReader;
  readonly pathOps: LexicalSandboxPathOperations;
}

/**
 * Resolves symlink-aware write and create targets within a sandbox.
 */
export class SymlinkAwareWriteResolver {
  private readonly ancestors: RealpathExistingAncestorResolver;

  private readonly metadata: ErrorMappingMetadataReader;

  private readonly pathOps: LexicalSandboxPathOperations;

  /**
   * Wires path operations, ancestor lookup, and metadata helpers for write resolution.
   *
   * @param dependencies The resolver collaborators.
   */
  public constructor(dependencies: ResolverDependencies) {
    const {
      ancestors,
      metadata,
      pathOps,
    } = dependencies;
    this.ancestors = ancestors;
    this.metadata = metadata;
    this.pathOps = pathOps;
  }

  /**
   * Handles the optional lstat operation.
   *
   * @param state The state input.
   * @param node The node input.
   * @returns The resulting value.
   */
  private static async optionalLstat(state: Ro<WriteState>, node: string): Promise<Stats | undefined> {
    try {
      return await state.runtime.fs.lstat(node);
    } catch (error: unknown) {
      if (!state.errors.isMissing(error)) {
        throw state.errors.from(error, 'access');
      }
      return NO_VALUE;
    }
  }

  /**
   * Resolves the for create.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForCreate(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    this.pathOps.assertTarget(target);
    const abs: string = path.resolve(context.root, target);
    if (abs === context.root) {
      return this.pathOps.resolvedTarget(
        context,
        context.root,
        target,
        context.root,
        false,
      );
    }
    return await this.createTarget(context, target);
  }

  /**
   * Resolves the for write.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolveForWrite(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    const state: WriteState = { ...context, target };
    return await this.resolveWriteStep(
      state,
      abs,
      SequenceIndexes.first,
    );
  }

  /**
   * Handles the canonical target operation.
   *
   * @param state The state input.
   * @param node The node input.
   * @returns The resulting value.
   */
  private async canonicalTarget(state: Ro<WriteState>, node: string): Promise<ResolvedTarget> {
    const real: string = await this.metadata.read(
      async (pathTarget: string): Promise<string> => await state.runtime.fs.realpath(pathTarget),
      node,
      state.target,
    );
    return this.pathOps.resolvedTarget(
      state,
      real,
      state.target,
      real,
    );
  }

  /**
   * Creates the target.
   *
   * @param context The context input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private async createTarget(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    this.pathOps.assertTarget(target);
    const abs: string = path.resolve(context.root, target);
    const { real, tail }: ExistingAncestor = await this.ancestors.resolve(context, path.dirname(abs));
    const full: string = path.join(
      real,
      ...tail,
      path.basename(abs),
    );
    return this.pathOps.resolvedTarget(
      context,
      full,
      target,
      real,
    );
  }

  /**
   * Reads the link target.
   *
   * @param state The state input.
   * @param node The node input.
   * @returns The resulting value.
   */
  private async readLinkTarget(state: Ro<WriteState>, node: string): Promise<string> {
    return await this.metadata.read(
      async (pathTarget: string): Promise<string> => await state.runtime.fs.readlink(pathTarget),
      node,
      state.target,
    );
  }

  /**
   * Resolves the write step.
   *
   * @param state The state input.
   * @param node The node input.
   * @param hops The hops input.
   * @returns The resulting value.
   */
  private async resolveWriteStep(
    state: Ro<WriteState>,
    node: string,
    hops: number,
  ): Promise<ResolvedTarget> {
    const stats: Stats | undefined = await SymlinkAwareWriteResolver.optionalLstat(state, node);
    if (typeof stats === 'undefined') {
      const created: ResolvedTarget = await this.createTarget(state, node);
      return { ...created, requested: state.target };
    }
    if (!stats.isSymbolicLink()) {
      return await this.canonicalTarget(state, node);
    }
    if (hops >= MAX_SYMLINK_HOPS) {
      throw new FsError(`Too many symbolic links: "${state.target}".`, 'io');
    }
    const link: string = await this.readLinkTarget(state, node);
    const next: string = path.resolve(path.dirname(node), link);
    return await this.resolveWriteStep(
      state,
      next,
      hops + SequenceIndexes.next,
    );
  }
}
