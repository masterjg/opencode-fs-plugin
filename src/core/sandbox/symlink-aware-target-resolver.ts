import * as path from 'node:path';
import type { ExistingAncestor } from './existing-ancestor.js';
import type { ExistingAncestorResolver } from './existing-ancestor-resolver.js';
import { FsError } from '../support/errors/fs-error.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import { ONE } from '../support/numbers/one.js';
import type { ResolvedTarget } from './resolved-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';
import type { SandboxMetadataReader } from './sandbox-metadata-reader.js';
import type { SandboxPathOperations } from './sandbox-path-operations.js';
import type { SandboxResolveOptions } from './sandbox-resolve-options.js';
import type { SandboxTargetResolver } from './sandbox-target-resolver.js';
import type { Stats } from 'node:fs';
import type { WriteState } from './write-state.js';
import { ZERO } from '../support/numbers/zero.js';

const MAX_SYMLINK_HOPS = 40;

/** Symlink-aware target resolver using injected path and metadata services. */
export class SymlinkAwareTargetResolver implements SandboxTargetResolver {
  private readonly ancestors: ExistingAncestorResolver;

  private readonly maxSymlinkHops: number = MAX_SYMLINK_HOPS;

  private readonly metadata: SandboxMetadataReader;

  private readonly noStats: Stats | undefined = NO_VALUE;

  private readonly one: number = ONE;

  private readonly pathOps: SandboxPathOperations;

  private readonly zero: number = ZERO;

  public constructor(
    pathOps: SandboxPathOperations,
    ancestors: ExistingAncestorResolver,
    metadata: SandboxMetadataReader,
  ) {
    this.ancestors = ancestors;
    this.metadata = metadata;
    this.pathOps = pathOps;
  }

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

  public async resolveForWrite(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    const state: WriteState = { ...context, target };
    return await this.resolveWriteStep(
      state,
      abs,
      this.zero,
    );
  }

  public async resolveParent(context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> {
    const abs: string = this.pathOps.absolute(context, target);
    const { real, tail }: ExistingAncestor = await this.ancestors.resolve(context, path.dirname(abs));
    const parent: string = tail.length > this.zero ? path.join(real, ...tail) : real;
    return this.pathOps.resolvedTarget(
      context,
      parent,
      target,
      real,
    );
  }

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

  private async createMissingTarget(state: Ro<WriteState>, node: string): Promise<ResolvedTarget> {
    const created: ResolvedTarget = await this.createTarget(state, node);
    return { ...created, requested: state.target };
  }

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

  private async optionalLstat(state: Ro<WriteState>, node: string): Promise<Stats | undefined> {
    try {
      return await state.runtime.fs.lstat(node);
    } catch (error: unknown) {
      if (!state.errors.isMissing(error)) {
        throw state.errors.from(error, 'access');
      }
      return this.noStats;
    }
  }

  private async readLinkTarget(state: Ro<WriteState>, node: string): Promise<string> {
    return await this.metadata.read(
      async (pathTarget: string): Promise<string> => await state.runtime.fs.readlink(pathTarget),
      node,
      state.target,
    );
  }

  private async resolveWriteStep(
    state: Ro<WriteState>,
    node: string,
    hops: number,
  ): Promise<ResolvedTarget> {
    const stats: Stats | undefined = await this.optionalLstat(state, node);
    if (typeof stats === 'undefined') {
      return await this.createMissingTarget(state, node);
    }
    if (!stats.isSymbolicLink()) {
      return await this.canonicalTarget(state, node);
    }
    if (hops >= this.maxSymlinkHops) {
      throw new FsError(`Too many symbolic links: "${state.target}".`, 'io');
    }
    const link: string = await this.readLinkTarget(state, node);
    const next: string = path.resolve(path.dirname(node), link);
    return await this.resolveWriteStep(
      state,
      next,
      hops + this.one,
    );
  }
}
