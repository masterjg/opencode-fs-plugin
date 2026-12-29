
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads archive files through the runtime with normalized errors. */
export class RuntimeArchiveFileReader {
  private readonly runner: FsErrorNormalizingRunner;

  public constructor(runner: FsErrorNormalizingRunner = new FsErrorNormalizingRunner()) {
    this.runner = runner;
  }

  public async read(ctx: Ro<RunContext>, full: string): Promise<Buffer> {
    const operation = async (): Promise<Buffer> => await ctx.runtime.fs.readFile(full);
    return await this.runner.run(operation);
  }
}
