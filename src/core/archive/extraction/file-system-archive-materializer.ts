import * as path from 'node:path';
import type { EntryKind as ArchiveEntryKind } from '../shared/entry-kind.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { FsErrorNormalizingRunner } from '../shared/fs-error-normalizing-runner.js';
import type { MaterializedEntry } from './materialized-entry.js';
import { ApplyingArchiveFileWriter as ModeApplyingArchiveFileWriter } from '../mode/applying-archive-file-writer.js';
import { NormalizingArchiveDirectoryMaker } from './normalizing-archive-directory-maker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DIRECTORY = 'directory';
const SYMLINK = 'symlink';

/** Materializes archive directories, symlinks, and regular files. */
export class FileSystemArchiveMaterializer {
  private readonly directories: NormalizingArchiveDirectoryMaker = new NormalizingArchiveDirectoryMaker();

  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  private readonly files: ModeApplyingArchiveFileWriter;

  private readonly fs: FsErrorNormalizingRunner;

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public constructor(
    files: ModeApplyingArchiveFileWriter = new ModeApplyingArchiveFileWriter(),
    runner: FsErrorNormalizingRunner = new FsErrorNormalizingRunner(),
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
      entry.data ?? Buffer.alloc(CollectionSizes.empty),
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
