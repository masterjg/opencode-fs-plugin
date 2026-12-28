import type { CopyLimiter } from './copy-limiter.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { MetadataPreserver } from './metadata-preserver.js';
import type { ModeTimeMetadataPreserverDependencies } from './mode-time-metadata-preserver-dependencies.js';
import { OCTAL_7777 } from '../../support/numbers/octal-7777.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Preserves file mode, access time, and modification time from source stats. */
export class ModeTimeMetadataPreserver implements MetadataPreserver {
  private readonly dependencies: Ro<ModeTimeMetadataPreserverDependencies>;

  public constructor(dependencies: Ro<ModeTimeMetadataPreserverDependencies>) {
    this.dependencies = dependencies;
  }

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
      OCTAL_7777,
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
