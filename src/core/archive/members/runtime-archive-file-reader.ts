
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Reads archive files through the runtime with normalized errors.
 */
export class RuntimeArchiveFileReader {
  private readonly runner: FsErrorNormalizingRunner;

  /**
   * Creates the runtime archive file reader instance.
   *
   * @param runner The runner input.
   */
  public constructor(runner: FsErrorNormalizingRunner = new FsErrorNormalizingRunner()) {
    this.runner = runner;
  }

  /**
   * Reads the configured value.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async read(ctx: Ro<RunContext>, full: string): Promise<Buffer> {
    /**
     * Handles the operation operation.
     *
     * @returns The resulting value.
     */
    const operation = async (): Promise<Buffer> => await ctx.runtime.fs.readFile(full);
    return await this.runner.run(operation);
  }
}
