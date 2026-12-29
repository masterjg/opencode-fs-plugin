import * as path from 'node:path';

import type { Buf } from '@/core/readonly/buf.js';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';

interface ArchiveFileWriterDependencies {
  readonly output: Ro<SafeArchiveOutputWriter>;
  readonly runner: Ro<FsErrorNormalizingRunner>;
}

/** Writes extracted files after creating parent directories and applying safe modes. */
export class ApplyingArchiveFileWriter {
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
