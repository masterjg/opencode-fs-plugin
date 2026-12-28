import * as path from 'node:path';
import type { ArchiveDirectoryCreating } from './archive-directory-creating.js';
import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ArchiveEntryMaterializing } from './archive-entry-materializing.js';
import type { ArchiveFileWriting } from './archive-file-writing.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './fs-error-normalizing-runner.js';
import type { MaterializedEntry } from './materialized-entry.js';
import { ModeApplyingArchiveFileWriter } from './mode-applying-archive-file-writer.js';
import { NormalizingArchiveDirectoryMaker } from './normalizing-archive-directory-maker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DIRECTORY = 'directory';
const SYMLINK = 'symlink';

/** Materializes archive directories, symlinks, and regular files. */
export class FileSystemArchiveMaterializer implements ArchiveEntryMaterializing {
  private readonly directories: Ro<ArchiveDirectoryCreating> = new NormalizingArchiveDirectoryMaker();

  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  private readonly files: Ro<ArchiveFileWriting>;

  private readonly fs: Ro<FsErrorNormalizing>;

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public constructor(
    files: Ro<ArchiveFileWriting> = new ModeApplyingArchiveFileWriter(),
    runner: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner(),
  ) {
    this.files = files;
    this.fs = runner;
  }

  public async materialize(
    ctx: Ro<RunContext>,
    entry: Ro<MaterializedEntry>,
  ): Promise<void> {
    if (entry.kind === this.directoryKind) {
      await this.directories.make(ctx, entry.target.full);
      return;
    }
    if (entry.kind === this.symlinkKind) {
      await this.writeSymlink(
        ctx,
        entry.target.full,
        entry.linkname ?? '',
      );
      return;
    }
    await this.files.write(
      ctx,
      entry.target.full,
      entry.data ?? Buffer.alloc(ZERO),
      entry.mode,
    );
  }

  private async writeSymlink(ctx: Ro<RunContext>, full: string, linkname: string): Promise<void> {
    await this.directories.make(ctx, path.dirname(full));
    await this.fs.run(
      async (): Promise<unknown> => await ctx.runtime.fs.symlink(linkname, full),
    );
  }
}
