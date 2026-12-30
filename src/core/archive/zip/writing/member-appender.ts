import { EntryDefaults } from '@/core/archive/zip/entry-defaults.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NormalizedSourceMemberReader } from '@/core/archive/members/normalized-source-member-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { Writer as ZipWriter } from '@/core/archive/zip/writing/writer.js';

/**
 * Adds directories, symlinks, and regular files to a yazl ZIP writer.
 */
export class MemberAppender {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly sources: NormalizedSourceMemberReader = new NormalizedSourceMemberReader();

  /**
   * Adds the configured value.
   *
   * @param ctx The ctx input.
   * @param writer The writer input.
   * @param members The members input.
   * @param level The level input.
   */
  public readonly add: (
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    members: Ro<readonly SourceMember[]>,
    level: number,
  ) => Promise<void> = async (
    ctx,
    writer,
    members,
    level,
  ): Promise<void> => {
    await ctx.tasks.eachSequential(members, async (member: Ro<SourceMember>): Promise<void> => {
      this.abort.check(ctx.signal);
      if (member.stats.isDirectory()) {
        this.addDirectory(writer, member);
        return;
      }
      if (member.stats.isSymbolicLink()) {
        await this.addSymlink(
          ctx,
          writer,
          member,
        );
        return;
      }
      this.addFile(
        writer,
        member,
        level,
      );
    });
  };

  /**
   * Adds the directory.
   *
   * @param writer The writer input.
   * @param member The member input.
   */
  private addDirectory(writer: Ro<ZipWriter>, member: Ro<SourceMember>): void {
    const name: string = this.sources.name(member.name);
    writer.addEmptyDirectory(`${name}/`, {
      mode: this.sources.mode(member.stats),
      mtime: member.stats.mtime,
    });
  }

  /**
   * Adds the file.
   *
   * @param writer The writer input.
   * @param member The member input.
   * @param level The level input.
   */
  private addFile(writer: Ro<ZipWriter>, member: Ro<SourceMember>, level: number): void {
    writer.addFile(member.full, this.sources.name(member.name), {
      compress: level !== EntryDefaults.compressionDisabled,
      compressionLevel: level,
      mode: this.sources.mode(member.stats),
      mtime: member.stats.mtime,
    });
  }

  /**
   * Adds the symlink.
   *
   * @param ctx The ctx input.
   * @param writer The writer input.
   * @param member The member input.
   */
  private async addSymlink(
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    member: Ro<SourceMember>,
  ): Promise<void> {
    const linkname: string = await this.sources.linkname(ctx, member.full);
    writer.addBuffer(Buffer.from(linkname), this.sources.name(member.name), {
      compress: true,
      mode: EntryDefaults.symlinkMode,
      mtime: member.stats.mtime,
    });
  }
}
