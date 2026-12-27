import { FsError } from '@/core/support/errors/fs-error.js';
import type { RmOptions } from './rm-options.js';
import type { RmRemovalStrategy } from './rm-removal-strategy.js';
import type { RmTarget } from './rm-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Runtime-backed rm unlink, recursive rm, and rmdir strategy. */
export class RmDirectoryRemover implements RmRemovalStrategy {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public async delete(task: Ro<RmTarget>, options: Ro<RmOptions>): Promise<void> {
    if (!task.stats.isDirectory() || task.stats.isSymbolicLink()) {
      await this.runtime.fs.unlink(task.target.full);
      return;
    }
    if (options.recursive ?? false) {
      await this.runtime.fs.rm(task.target.full, {
        force: false,
        recursive: true,
      });
      return;
    }
    if (!(options.dir ?? false)) {
      throw new FsError(`"${task.requested}" is a directory; use recursive: true or dir: true.`, 'not-file');
    }
    await this.runtime.fs.rmdir(task.target.full);
  }
}
