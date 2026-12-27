import type * as tar from 'tar-stream';
import type { ArchiveNamer } from '@/tools/shared/archive/archive-namer.js';
import type { FsErrorNormalizing } from '@/tools/shared/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/tools/shared/archive/with-fs-errors.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SlashArchiveNamer } from '@/tools/shared/archive/archive-name.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { Stats } from 'node:fs';
import type { TarMemberAppending } from './tar-member-appending.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface MemberHeaderFields {
  readonly gid: number;
  readonly linkname: string;
  readonly mode: number;
  readonly mtime: Date;
  readonly name: string;
  readonly size: number;
  readonly type: 'file' | 'directory' | 'symlink';
  readonly uid: number;
}

/** Appends files, directories, and symlinks as tar pack entries. */
export class TarMemberAppender implements TarMemberAppending {
  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly modeMask: number = OCTAL_7777;

  private readonly namer: Ro<ArchiveNamer> = new SlashArchiveNamer();

  private readonly zero: number = ZERO;

  private static memberKind(stats: Ro<Stats>): 'file' | 'directory' | 'symlink' {
    if (stats.isDirectory()) {
      return 'directory';
    }
    if (stats.isSymbolicLink()) {
      return 'symlink';
    }
    return 'file';
  }

  public async append(
    ctx: Ro<RunContext>,
    pack: Ro<tar.Pack>,
    members: Ro<readonly SourceMember[]>,
  ): Promise<string[]> {
    const names: string[] = [];
    await ctx.tasks.eachSequential(members, async (member: Ro<SourceMember>): Promise<void> => {
      const header: tar.Header = await this.memberHeader(ctx, member);
      if (member.stats.isFile()) {
        const data: Buffer = await this.fs.run(
          async (): Promise<Buffer> => await ctx.runtime.fs.readFile(member.full),
        );
        pack.entry(header, data);
      } else {
        pack.entry(header);
      }
      names.push(header.name);
    });
    return names;
  }

  private header(fields: Ro<MemberHeaderFields>): tar.Header {
    return {
      ...fields,
      devmajor: this.zero,
      devminor: this.zero,
      gname: '',
      uname: '',
    };
  }

  private async memberHeader(
    ctx: Ro<RunContext>,
    member: Ro<SourceMember>,
  ): Promise<tar.Header> {
    const linkname: string = member.stats.isSymbolicLink()
      ? await this.fs.run(
        async (): Promise<string> => await ctx.runtime.fs.readlink(member.full),
      )
      : '';
    return this.header({
      gid: member.stats.gid,
      linkname,
      mode: this.bitwise.and(member.stats.mode, this.modeMask),
      mtime: member.stats.mtime,
      name: this.namer.name(member.name),
      size: member.stats.isFile() ? member.stats.size : this.zero,
      type: TarMemberAppender.memberKind(member.stats),
      uid: member.stats.uid,
    });
  }
}
