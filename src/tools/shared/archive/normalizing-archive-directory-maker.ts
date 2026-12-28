import type { ArchiveDirectoryCreating } from './archive-directory-creating.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './fs-error-normalizing-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates extraction directories recursively through normalized runtime I/O. */
export class NormalizingArchiveDirectoryMaker implements ArchiveDirectoryCreating {
  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  public async make(ctx: Ro<RunContext>, full: string): Promise<void> {
    await this.fs.run(
      async (): Promise<unknown> => await ctx.runtime.fs.mkdir(full, { recursive: true }),
    );
  }
}
