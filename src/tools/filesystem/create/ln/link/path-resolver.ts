import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Source as LinkSource } from '@/tools/filesystem/create/ln/link/source.js';
import type { Input as LnInput } from '@/tools/filesystem/create/ln/input.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed link destination and source resolver.
 */
export class PathResolver {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly nodePath: typeof path = path;

  /**
   * Creates a resolver backed by the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.metadata = PathResolver.createMetadata(runtime);
  }

  /**
   * Builds a metadata reader from the runtime and an errno normalizer.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private static createMetadata(runtime: Ro<Runtime>): RuntimeFileMetadataReader {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    return new RuntimeFileMetadataReader({
      errors,
      runtime,
    });
  }

  /**
   * Checks the directory condition.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async isDirectory(full: string): Promise<boolean> {
    const stats: Stats | undefined = await this.metadata.optionalLstat(full);
    return stats?.isDirectory() ?? false;
  }

  /**
   * Handles the link path for operation.
   *
   * @param requested The requested input.
   * @param destFull The dest full input.
   * @param joinInto The join into input.
   * @returns The resulting value.
   */
  public linkPathFor(requested: string, destFull: string, joinInto: boolean): string {
    if (joinInto) {
      return this.nodePath.join(destFull, this.nodePath.basename(this.nodePath.resolve(requested)));
    }
    return destFull;
  }

  /**
   * Handles the source for operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param linkFull The link full input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async sourceFor(
    ctx: Ro<RunContext>,
    requested: string,
    linkFull: string,
    input: Ro<LnInput>,
  ): Promise<LinkSource> {
    if (input.symbolic ?? false) {
      return this.symbolicSource(
        ctx,
        requested,
        linkFull,
        input,
      );
    }
    const source: ResolvedTarget = input.noDereference ?? false
      ? await ctx.sandbox.resolveExisting(requested)
      : await ctx.sandbox.resolveFollow(requested);
    return {
      entries: [this.permissionEntry(ctx, source)],
      text: source.full,
    };
  }

  /**
   * Handles the permission entry operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private permissionEntry(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: this.nodePath.dirname(target.full),
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }

  /**
   * Handles the symbolic source operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param linkFull The link full input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private symbolicSource(
    ctx: Ro<RunContext>,
    requested: string,
    linkFull: string,
    input: Ro<LnInput>,
  ): LinkSource {
    const target: string = this.nodePath.resolve(ctx.sandbox.root, requested);
    if (input.relative ?? false) {
      return {
        entries: [],
        text: this.nodePath.relative(this.nodePath.dirname(linkFull), target),
      };
    }
    return {
      entries: [],
      text: requested,
    };
  }
}
