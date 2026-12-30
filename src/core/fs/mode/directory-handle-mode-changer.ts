import { constants } from 'node:fs';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const OPEN_FLAGS: number = constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW;

/**
 * Changes directory modes through a no-follow directory handle with fallback.
 */
export class DirectoryHandleModeChanger extends RuntimeService {
  private readonly errors: Ro<ErrorNormalizer>;

  /**
   * Creates the directory handle mode changer instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(runtime: Ro<Runtime>, errors: Ro<ErrorNormalizer>) {
    super(runtime);
    this.errors = errors;
  }

  /**
   * Handles the change operation.
   *
   * @param full The full input.
   * @param mode The mode input.
   */
  public async change(full: string, mode: number): Promise<void> {
    let handle: FileHandle | undefined;
    try {
      handle = await this.runtime.fs.open(full, OPEN_FLAGS);
      await handle.chmod(mode);
    } catch (error: unknown) {
      if (this.errors.code(error) !== 'EACCES') {
        throw this.errors.from(error);
      }
      await this.changeUnreadable(full, mode);
    } finally {
      await handle?.close();
    }
  }

  /**
   * Handles the change unreadable operation.
   *
   * @param full The full input.
   * @param mode The mode input.
   */
  private async changeUnreadable(full: string, mode: number): Promise<void> {
    try {
      const stats = await this.runtime.fs.lstat(full);
      if (!stats.isDirectory()) {
        throw new FsError(`Blocked directory mode: "${full}" is not a directory.`, 'archive');
      }
      await this.runtime.fs.chmod(full, mode);
    } catch (error: unknown) {
      if (FsError.is(error)) {
        throw error;
      }
      throw this.errors.from(error);
    }
  }
}
