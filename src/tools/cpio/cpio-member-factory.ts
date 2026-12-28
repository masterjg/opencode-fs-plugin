import type { ArchiveCreateInputReading } from '@/core/archive/archive-create-input-reading.js';
import { ArchiveInputByteReader } from '@/core/archive/archive-input-byte-reader.js';
import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArchiveMemberNameNormalizing } from '@/core/archive/archive-member-name-normalizing.js';
import type { ArchivePathSeparatorNormalizing } from '@/core/archive/archive-path-separator-normalizing.js';
import type { CpioInput } from './cpio-input.js';
import type { CpioMemberBuilding } from './cpio-member-building.js';
import type { FsErrorNormalizing } from '@/core/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/core/archive/fs-error-normalizing-runner.js';
import type { IO } from '@/core/contracts/io.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberNameNormalizer } from '@/core/archive/safe-archive-member-name-normalizer.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/slash-path-separator-normalizer.js';
import type { Stats } from 'node:fs';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_MEMBER = 'stdin';
const STDIN_MODE = 0o100644;

/** Builds cpio members from filesystem paths or stdin bytes. */
export class CpioMemberFactory implements CpioMemberBuilding {
  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly defaultMode: number = STDIN_MODE;

  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly inputs: Ro<ArchiveCreateInputReading> = new ArchiveInputByteReader();

  private readonly namer: Ro<ArchivePathSeparatorNormalizing> = new SlashPathSeparatorNormalizer();

  private readonly names: Ro<ArchiveMemberNameNormalizing> = new SafeArchiveMemberNameNormalizer();

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly thousand: number = THOUSAND;

  private readonly zero: number = ZERO;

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
      mtime: Math.floor(this.numbers.toNumber(stats.mtimeMs) / this.thousand),
      name: this.namer.name(name),
      uid: stats.uid,
    };
  }

  public async buildStdin(
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ): Promise<ArchiveMember> {
    const data: Buffer = await this.inputs.read(input, io);
    const name: string = this.names.normalize(input.member ?? this.defaultMember);
    return {
      data,
      gid: this.zero,
      mode: this.defaultMode,
      mtime: Math.floor(ctx.runtime.now() / this.thousand),
      name,
      uid: this.zero,
    };
  }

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
    return Buffer.alloc(this.zero);
  }
}
