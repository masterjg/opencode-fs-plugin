import { InputByteReader as ArchiveInputByteReader } from '@/core/archive/members/input-byte-reader.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { CpioHeaderDefaults } from '@/tools/archive/cpio/header/cpio-header-defaults.js';
import type { Input as CpioInput } from '@/tools/archive/cpio/input.js';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { IO } from '@/core/contracts/io.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveMemberNameNormalizer as SafeArchiveMemberNameNormalizer,
} from '@/core/archive/safe/archive-member-name-normalizer.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';

const DEFAULT_MEMBER = 'stdin';

const STDIN_MODE = 0o100644;

/**
 * Builds cpio members from filesystem paths or stdin bytes.
 */
export class Factory {
  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly defaultMode: number = STDIN_MODE;

  private readonly fs: FsErrorNormalizingRunner = new FsErrorNormalizingRunner();

  private readonly inputs: ArchiveInputByteReader = new ArchiveInputByteReader();

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  private readonly names: SafeArchiveMemberNameNormalizer = new SafeArchiveMemberNameNormalizer();

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  /**
   * Builds the path.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param name The name input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public async buildPath(
    ctx: Ro<RunContext>,
    full: string,
    name: string,
    stats: Ro<Stats>,
  ): Promise<ArchiveMember> {
    return {
      data: await this.entryData(
        ctx,
        full,
        stats,
      ),
      gid: stats.gid,
      mode: stats.mode,
      mtime: Math.floor(this.numbers.toNumber(stats.mtimeMs) / TimeUnits.millisecondsPerSecond),
      name: this.namer.name(name),
      uid: stats.uid,
    };
  }

  /**
   * Builds the stdin.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async buildStdin(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ArchiveMember> {
    const data: Buffer = await this.inputs.read(input, io);
    const name: string = this.names.normalize(input.member ?? this.defaultMember);
    return {
      data,
      gid: CpioHeaderDefaults.absentOwnerId,
      mode: this.defaultMode,
      mtime: Math.floor(ctx.runtime.now() / TimeUnits.millisecondsPerSecond),
      name,
      uid: CpioHeaderDefaults.absentOwnerId,
    };
  }

  /**
   * Handles the entry data operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private async entryData(
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
  ): Promise<Buffer> {
    if (stats.isSymbolicLink()) {
      const link: string = await this.fs.run(
        async (): Promise<string> => await ctx.runtime.fs.readlink(full),
      );
      return Buffer.from(link, 'utf8');
    }
    if (stats.isFile()) {
      return await this.fs.run(
        async (): Promise<Buffer> => await ctx.runtime.fs.readFile(full),
      );
    }
    return Buffer.alloc(CollectionSizes.empty);
  }
}
