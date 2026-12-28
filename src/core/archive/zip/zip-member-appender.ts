import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NormalizedSourceMemberReader } from '@/core/archive/normalized-source-member-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/source-member.js';
import type { SourceMemberReading } from '@/core/archive/source-member-reading.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipMemberAppending } from './zip-member-appending.js';
import type { ZipWriter } from './zip-writer.js';

const OCTAL_120777 = 0o120777;

/** Adds directories, symlinks, and regular files to a yazl ZIP writer. */
export class ZipMemberAppender implements ZipMemberAppending {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly sources: Ro<SourceMemberReading> = new NormalizedSourceMemberReader();

  private readonly zero: number = ZERO;

  public readonly add: ZipMemberAppending['add'] = async (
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

  private addDirectory(writer: Ro<ZipWriter>, member: Ro<SourceMember>): void {
    const name: string = this.sources.name(member.name);
    writer.addEmptyDirectory(`${name}/`, {
      mode: this.sources.mode(member.stats),
      mtime: member.stats.mtime,
    });
  }

  private addFile(writer: Ro<ZipWriter>, member: Ro<SourceMember>, level: number): void {
    writer.addFile(member.full, this.sources.name(member.name), {
      compress: level !== this.zero,
      compressionLevel: level,
      mode: this.sources.mode(member.stats),
      mtime: member.stats.mtime,
    });
  }

  private async addSymlink(
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    member: Ro<SourceMember>,
  ): Promise<void> {
    const linkname: string = await this.sources.linkname(ctx, member.full);
    writer.addBuffer(Buffer.from(linkname), this.sources.name(member.name), {
      compress: true,
      mode: OCTAL_120777,
      mtime: member.stats.mtime,
    });
  }
}
