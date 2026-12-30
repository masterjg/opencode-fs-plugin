import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';

/**
 * Preserves file mode, access time, and modification time from source stats.
 */
export class ModeTimeMetadataPreserver {
  private readonly dependencies: Ro<ModeTimeMetadataPreserverDependencies>;

  /**
   * Creates the mode time metadata preserver instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ModeTimeMetadataPreserverDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the preserve operation.
   *
   * @param dest The dest input.
   * @param stats The stats input.
   * @param limit The limit input.
   */
  public async preserve(
    dest: string,
    stats: Ro<Stats>,
    limit?: Ro<CopyLimiter>,
  ): Promise<void> {
    if (typeof limit === 'undefined') {
      await this.applyMetadata(dest, stats);
      return;
    }
    await limit.run(async (): Promise<void> => {
      await this.applyMetadata(dest, stats);
    });
  }

  /**
   * Applies the metadata.
   *
   * @param dest The dest input.
   * @param stats The stats input.
   */
  private async applyMetadata(dest: string, stats: Ro<Stats>): Promise<void> {
    const current: Stats = await this.dependencies.calls.run(
      async (): Promise<Stats> => await this.dependencies.runtime.fs.lstat(dest),
    );
    if (current.isSymbolicLink()) {
      throw new FsError(
        `Refusing to preserve metadata through symbolic link: "${dest}".`,
        'invalid',
      );
    }
    const mode: number = this.dependencies.bitwise.and(
      this.dependencies.numbers.toNumber(stats.mode),
      FileModeMasks.fullPermissions,
    );
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.chmod(dest, mode);
      await this.dependencies.runtime.fs.utimes(
        dest,
        stats.atime,
        stats.mtime,
      );
    });
  }
}

/**
 * Collaborators required by the metadata preserver.
 */
interface ModeTimeMetadataPreserverDependencies {
  readonly bitwise: Ro<IntegerBitwiseOperations>;
  readonly calls: Ro<FsCallRunner>;
  readonly numbers: Ro<NumericStatConverter>;
  readonly runtime: Ro<Runtime>;
}
