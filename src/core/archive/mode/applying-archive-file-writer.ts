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

/**
 * Writes extracted files after creating parent directories and applying safe modes.
 */
export class ApplyingArchiveFileWriter {
  private readonly dependencies: Ro<ArchiveFileWriterDependencies>;

  /**
   * Creates the applying archive file writer instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(
    dependencies: Ro<ArchiveFileWriterDependencies> = {
      output: new SafeArchiveOutputWriter(),
      runner: new FsErrorNormalizingRunner(),
    },
  ) {
    this.dependencies = dependencies;
  }

  /**
   * Writes the configured value.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param data The data input.
   * @param mode The mode input.
   */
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
