import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { LinkSource } from './link-source.js';
import type { LinkTargetResolver } from './link-target-resolver.js';
import type { LnInput } from './ln-input.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';

/** Runtime-backed link destination and source resolver. */
export class LinkPathResolver implements LinkTargetResolver {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly nodePath: typeof path = path;

  /** Creates a resolver backed by the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    this.metadata = LinkPathResolver.createMetadata(runtime);
  }

  /** Builds a metadata reader from the runtime and an errno normalizer. */
  private static createMetadata(runtime: Ro<Runtime>): RuntimeFileMetadataReader {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    return new RuntimeFileMetadataReader({
      errors,
      runtime,
    });
  }

  public async isDirectory(full: string): Promise<boolean> {
    const stats: Stats | undefined = await this.metadata.optionalLstat(full);
    return stats?.isDirectory() ?? false;
  }

  public linkPathFor(requested: string, destFull: string, joinInto: boolean): string {
    if (joinInto) {
      return this.nodePath.join(destFull, this.nodePath.basename(this.nodePath.resolve(requested)));
    }
    return destFull;
  }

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

  private permissionEntry(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: this.nodePath.dirname(target.full),
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }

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
