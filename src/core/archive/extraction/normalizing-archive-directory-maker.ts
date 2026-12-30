
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Creates extraction directories recursively through normalized runtime I/O.
 */
export class NormalizingArchiveDirectoryMaker {
  private readonly fs: FsErrorNormalizingRunner = new FsErrorNormalizingRunner();

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   */
  public async make(ctx: Ro<RunContext>, full: string): Promise<void> {
    await this.fs.run(
      async (): Promise<unknown> => await ctx.runtime.fs.mkdir(full, { recursive: true }),
    );
  }
}
