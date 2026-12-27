import type { ArchiveNamer } from '@/tools/shared/archive/archive-namer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsErrorNormalizing } from '@/tools/shared/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/tools/shared/archive/with-fs-errors.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SlashArchiveNamer } from '@/tools/shared/archive/archive-name.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipMember } from './zip-member.js';
import type { ZipMemberAppending } from './zip-member-appending.js';
import type { ZipWriter } from './zip-writer.js';

const OCTAL_120777 = 0o120777;

/** Adds directories, symlinks, and regular files to a yazl ZIP writer. */
export class ZipMemberAppender implements ZipMemberAppending {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly namer: Ro<ArchiveNamer> = new SlashArchiveNamer();

  private readonly zero: number = ZERO;

  public async add(
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    members: Ro<readonly ZipMember[]>,
    level: number,
  ): Promise<void> {
    await ctx.tasks.eachSequential(members, async (member: Ro<ZipMember>): Promise<void> => {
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
  }

  private addDirectory(writer: Ro<ZipWriter>, member: Ro<ZipMember>): void {
    const name: string = this.namer.name(member.name);
    writer.addEmptyDirectory(`${name}/`, {
      mode: this.modeOf(member),
      mtime: member.stats.mtime,
    });
  }

  private addFile(writer: Ro<ZipWriter>, member: Ro<ZipMember>, level: number): void {
    writer.addFile(member.full, this.namer.name(member.name), {
      compress: level !== this.zero,
      compressionLevel: level,
      mode: this.modeOf(member),
      mtime: member.stats.mtime,
    });
  }

  private async addSymlink(
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    member: Ro<ZipMember>,
  ): Promise<void> {
    const linkname: string = await this.fs.run(
      async (): Promise<string> => await ctx.runtime.fs.readlink(member.full),
    );
    writer.addBuffer(Buffer.from(linkname), this.namer.name(member.name), {
      compress: true,
      mode: OCTAL_120777,
      mtime: member.stats.mtime,
    });
  }

  private modeOf(member: Ro<ZipMember>): number {
    return this.bitwise.and(member.stats.mode, OCTAL_7777);
  }
}
