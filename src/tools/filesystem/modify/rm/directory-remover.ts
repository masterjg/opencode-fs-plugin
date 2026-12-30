import { FsError } from '@/core/errors/fs-error.js';
import type { Options as RmOptions } from '@/tools/filesystem/modify/rm/options.js';
import type { Target as RmTarget } from '@/tools/filesystem/modify/rm/target.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * Runtime-backed rm unlink, recursive rm, and rmdir strategy.
 */
export class DirectoryRemover extends RuntimeService {
  /**
   * Deletes the configured value.
   *
   * @param task The task input.
   * @param options The options input.
   */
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
