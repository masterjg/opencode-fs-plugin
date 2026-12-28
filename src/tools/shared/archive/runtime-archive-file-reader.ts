import type { ArchiveFileReading } from './archive-file-reading.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './fs-error-normalizing-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads archive files through the runtime with normalized errors. */
export class RuntimeArchiveFileReader implements ArchiveFileReading {
  private readonly runner: Ro<FsErrorNormalizing>;

  public constructor(runner: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner()) {
    this.runner = runner;
  }

  public async read(ctx: Ro<RunContext>, full: string): Promise<Buffer> {
    const operation = async (): Promise<Buffer> => await ctx.runtime.fs.readFile(full);
    return await this.runner.run(operation);
  }
}
