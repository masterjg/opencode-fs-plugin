import type { CopyLimiter } from './copy-limiter.js';
import type { CopyOptions } from './copy-options.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SourceStatsReader } from './source-stats-reader.js';
import type { SourceStatsReaderDependencies } from './source-stats-reader-dependencies.js';
import type { Stats } from 'node:fs';

/** Runtime-backed source metadata reader using lstat or stat by option. */
export class RuntimeSourceStatsReader implements SourceStatsReader {
  private readonly dependencies: Ro<SourceStatsReaderDependencies>;

  public constructor(dependencies: Ro<SourceStatsReaderDependencies>) {
    this.dependencies = dependencies;
  }

  public async read(
    src: string,
    options: Ro<CopyOptions>,
    limit: Ro<CopyLimiter>,
  ): Promise<Stats> {
    return await limit.run(async (): Promise<Stats> => await this.dependencies.calls.run(
      async (): Promise<Stats> => {
        if (options.dereference ?? true) {
          return await this.dependencies.runtime.fs.stat(src);
        }
        return await this.dependencies.runtime.fs.lstat(src);
      },
    ));
  }
}
