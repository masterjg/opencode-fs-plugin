import type * as tar from 'tar-stream';
import { NormalizedSourceMemberReader } from '@/tools/shared/archive/normalized-source-member-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { SourceMemberReading } from '@/tools/shared/archive/source-member-reading.js';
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
  private readonly sources: Ro<SourceMemberReading> = new NormalizedSourceMemberReader();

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
        const data: Buffer = await this.sources.data(ctx, member.full);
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
      ? await this.sources.linkname(ctx, member.full)
      : '';
    return this.header({
      gid: member.stats.gid,
      linkname,
      mode: this.sources.mode(member.stats),
      mtime: member.stats.mtime,
      name: this.sources.name(member.name),
      size: member.stats.isFile() ? member.stats.size : this.zero,
      type: TarMemberAppender.memberKind(member.stats),
      uid: member.stats.uid,
    });
  }
}
