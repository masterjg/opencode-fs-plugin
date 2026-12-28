import * as path from 'node:path';
import type { ArchiveFileWriting } from './archive-file-writing.js';
import type { ArchiveOutputWriting } from './archive-output-writing.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './fs-error-normalizing-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from './safe-archive-output-writer.js';

interface ArchiveFileWriterDependencies {
  readonly output: Ro<ArchiveOutputWriting>;
  readonly runner: Ro<FsErrorNormalizing>;
}

/** Writes extracted files after creating parent directories and applying safe modes. */
export class ModeApplyingArchiveFileWriter implements ArchiveFileWriting {
  private readonly dependencies: Ro<ArchiveFileWriterDependencies>;

  public constructor(
    dependencies: Ro<ArchiveFileWriterDependencies> = {
      output: new SafeArchiveOutputWriter(),
      runner: new FsErrorNormalizingRunner(),
    },
  ) {
    this.dependencies = dependencies;
  }

  public async write(
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
    mode: number,
  ): Promise<void> {
    await this.dependencies.runner.run(
      async (): Promise<unknown> => await ctx.runtime.fs.mkdir(
        path.dirname(full),
        { recursive: true },
      ),
    );
    await this.dependencies.output.writeWithMode(
      ctx,
      full,
      data,
      mode,
    );
  }
}
