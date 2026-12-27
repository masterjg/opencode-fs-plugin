import * as path from 'node:path';
import type { ArchiveFileWriting } from './archive-file-writing.js';
import type { ArchiveOutputWriting } from './archive-output-writing.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './with-fs-errors.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from './write-archive-output.js';

/** Writes extracted files after creating parent directories and applying safe modes. */
export class ModeApplyingArchiveFileWriter implements ArchiveFileWriting {
  private readonly fs: Ro<FsErrorNormalizing>;

  private readonly output: Ro<ArchiveOutputWriting>;

  public constructor(
    output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter(),
    runner: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner(),
  ) {
    this.output = output;
    this.fs = runner;
  }

  public async write(
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
    mode: number,
  ): Promise<void> {
    await this.fs.run(
      async (): Promise<unknown> => await ctx.runtime.fs.mkdir(
        path.dirname(full),
        { recursive: true },
      ),
    );
    await this.output.writeWithMode(
      ctx,
      full,
      data,
      mode,
    );
  }
}
