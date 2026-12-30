import type * as tar from 'tar-stream';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NormalizedSourceMemberReader } from '@/core/archive/members/normalized-source-member-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Stats } from 'node:fs';
import { TarHeaderDefaults } from '@/tools/archive/tar/tar-header-defaults.js';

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

/**
 * Appends files, directories, and symlinks as tar pack entries.
 */
export class MemberAppender {
  private readonly defaultDeviceNumber: number = TarHeaderDefaults.noDeviceNumber;

  private readonly sources: NormalizedSourceMemberReader = new NormalizedSourceMemberReader();

  /**
   * Handles the member kind operation.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private static memberKind(stats: Ro<Stats>): 'file' | 'directory' | 'symlink' {
    if (stats.isDirectory()) {
      return 'directory';
    }
    if (stats.isSymbolicLink()) {
      return 'symlink';
    }
    return 'file';
  }

  /**
   * Appends the configured value.
   *
   * @param ctx The ctx input.
   * @param pack The pack input.
   * @param members The members input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the header operation.
   *
   * @param fields The fields input.
   * @returns The resulting value.
   */
  private header(fields: Ro<MemberHeaderFields>): tar.Header {
    return {
      ...fields,
      devmajor: this.defaultDeviceNumber,
      devminor: this.defaultDeviceNumber,
      gname: '',
      uname: '',
    };
  }

  /**
   * Handles the member header operation.
   *
   * @param ctx The ctx input.
   * @param member The member input.
   * @returns The resulting value.
   */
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
      size: member.stats.isFile() ? member.stats.size : CollectionSizes.empty,
      type: MemberAppender.memberKind(member.stats),
      uid: member.stats.uid,
    });
  }
}
