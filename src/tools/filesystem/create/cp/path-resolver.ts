import type { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Flags as CpFlags } from '@/tools/filesystem/create/cp/flags.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import type { Source as CpSource } from '@/tools/filesystem/create/cp/source.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Sandbox-backed cp source resolver with symlink referent capture.
 */
export class PathResolver {
  private readonly dependencies: Ro<CpPathResolverDependencies>;

  /**
   * Creates the path resolver instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<CpPathResolverDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param flags The flags input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    flags: Ro<CpFlags>,
  ): Promise<CpSource[]> {
    const requestedSources: readonly string[] = this.dependencies.aliases.sourcesFrom(input);
    if (requestedSources.length === CollectionSizes.empty) {
      throw new FsError('cp needs sources: [...]', 'invalid');
    }
    const sources: CpSource[] = [];
    await ctx.tasks.eachSequential(requestedSources, async (requested: string): Promise<void> => {
      sources.push(await this.sourceFor(
        ctx,
        requested,
        flags,
      ));
    });
    return sources;
  }

  /**
   * Handles the source for operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param flags The flags input.
   * @returns The resulting value.
   */
  private async sourceFor(
    ctx: Ro<RunContext>,
    requested: string,
    flags: Ro<CpFlags>,
  ): Promise<CpSource> {
    const target = flags.dereference
      ? await ctx.sandbox.resolveFollow(requested)
      : await ctx.sandbox.resolveExisting(requested);
    const stats: Stats = flags.dereference
      ? await ctx.sandbox.stat(target.full, requested)
      : await ctx.sandbox.lstat(target.full, requested);
    if (stats.isDirectory() && !flags.recursive) {
      throw new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file');
    }
    const isSymlink: boolean = !flags.dereference && stats.isSymbolicLink();
    const referent = isSymlink
      ? await this.dependencies.metadata.symlinkReferent(ctx.sandbox, requested)
      : NO_VALUE;
    return {
      dev: this.dependencies.numbers.toNumber(stats.dev),
      full: target.full,
      ino: this.dependencies.numbers.toNumber(stats.ino),
      isDirectory: stats.isDirectory(),
      isSymlink,
      referent,
      requested,
    };
  }
}

/**
 * Collaborators used by the cp source resolver.
 */
interface CpPathResolverDependencies {
  readonly aliases: Ro<AliasInputResolver>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<NumericStatConverter>;
}
