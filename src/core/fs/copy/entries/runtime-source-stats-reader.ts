import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { Options as CopyOptions } from '@/core/fs/copy/policy/options.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed source metadata reader using lstat or stat by option.
 */
export class RuntimeSourceStatsReader {
  private readonly dependencies: Ro<SourceStatsReaderDependencies>;

  /**
   * Creates the runtime source stats reader instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<SourceStatsReaderDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Reads the configured value.
   *
   * @param src The src input.
   * @param options The options input.
   * @param limit The limit input.
   * @returns The resulting value.
   */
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

/**
 * Collaborators required by the runtime source-stats reader.
 */
interface SourceStatsReaderDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
