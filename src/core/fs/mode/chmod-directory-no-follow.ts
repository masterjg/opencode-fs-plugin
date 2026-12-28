import { constants } from 'node:fs';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '../../support/errors/fs-error.js';
import type { NoFollowModeChanger } from './no-follow-mode-changer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const OPEN_FLAGS: number = constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW;

/** Changes directory modes through a no-follow directory handle with fallback. */
export class DirectoryHandleModeChanger extends RuntimeService implements NoFollowModeChanger {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(runtime: Ro<Runtime>, errors: Ro<ErrorNormalizer>) {
    super(runtime);
    this.errors = errors;
  }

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

  private async changeUnreadable(full: string, mode: number): Promise<void> {
    try {
      const stats = await this.runtime.fs.lstat(full);
      if (!stats.isDirectory()) {
        throw new FsError(`Blocked directory mode: "${full}" is not a directory.`, 'archive');
      }
      await this.runtime.fs.chmod(full, mode);
    } catch (error: unknown) {
      if (error instanceof FsError) {
        throw error;
      }
      throw this.errors.from(error);
    }
  }
}
