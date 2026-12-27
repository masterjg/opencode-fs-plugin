import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpSource } from './cp-path.js';
import type { CpSourcesResolver } from './cp-sources-resolver.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputAliasResolver } from '@/core/input/input-alias-resolver.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { Stats } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Sandbox-backed cp source resolver with symlink referent capture. */
export class CpPathResolver implements CpSourcesResolver {
  private readonly aliases: Ro<InputAliasResolver>;

  private readonly metadata: Ro<FileMetadataReader>;

  private readonly numbers: Ro<StatNumberConverter>;

  public constructor(
    metadata: Ro<FileMetadataReader>,
    numbers: Ro<StatNumberConverter>,
    aliases: Ro<InputAliasResolver>,
  ) {
    this.aliases = aliases;
    this.metadata = metadata;
    this.numbers = numbers;
  }

  public async resolve(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    flags: Ro<CpFlags>,
  ): Promise<CpSource[]> {
    const requestedSources: readonly string[] = this.aliases.sourcesFrom(input);
    if (requestedSources.length === ZERO) {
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
      ? await this.metadata.symlinkReferent(ctx.sandbox, requested)
      : NO_VALUE;
    return {
      dev: this.numbers.toNumber(stats.dev),
      full: target.full,
      ino: this.numbers.toNumber(stats.ino),
      isDirectory: stats.isDirectory(),
      isSymlink,
      referent,
      requested,
    };
  }
}
