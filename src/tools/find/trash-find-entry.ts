import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FindEntryTrashing } from './find-entry-trashing.js';
import type { FindTrashPaths } from './find-trash-paths.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SafeFindTargetResolver } from './safe-find-target-resolver.js';
import type { SafeFindTargetResolving } from './safe-find-target-resolving.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const TRASH_INFO_MODE = 0o600;

/** Moves one resolved find match into the XDG home trash. */
export class TrashFindEntry implements FindEntryTrashing {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly targets: Ro<SafeFindTargetResolving> = new SafeFindTargetResolver();

  /** Removes a stale trashinfo file after a cross-device failure. */
  private static async removeInfo(runtime: Ro<Runtime>, infoPath: string): Promise<void> {
    await runtime.fs.unlink(infoPath).catch((): undefined => NO_VALUE);
  }

  /** Moves one matched entry into the XDG trash and returns its path. */
  public async trash(
    ctx: Ro<RunContext>,
    directories: Ro<FindTrashPaths>,
    requested: string,
  ): Promise<string> {
    const target: ResolvedTarget = await this.targets.resolve(ctx, requested);
    await ctx.permissionFor('fs_trash').assert([{ boundary: target.full, target }]);
    const name: string = await this.availableName(
      ctx.runtime,
      directories.files,
      path.basename(target.full),
      ZERO,
    );
    const infoPath: string = path.join(directories.info, `${name}.trashinfo`);
    await this.writeInfo(
      ctx.runtime,
      infoPath,
      target.full,
    );
    await this.rename(
      ctx.runtime,
      target.full,
      path.join(directories.files, name),
      infoPath,
      requested,
    );
    return requested;
  }

  /** Chooses a non-existing numbered trash name. */
  private async availableName(
    runtime: Ro<Runtime>,
    dir: string,
    base: string,
    suffix: number,
  ): Promise<string> {
    const candidate: string = suffix === ZERO ? base : `${base}.${String(suffix)}`;
    const exists: boolean = await runtime.fs.lstat(path.join(dir, candidate))
      .then((): boolean => true, (): boolean => false);
    if (!exists) {
      return candidate;
    }
    return await this.availableName(
      runtime,
      dir,
      base,
      suffix + ONE,
    );
  }

  /** Renames an entry into the trash files directory. */
  private async rename(
    runtime: Ro<Runtime>,
    full: string,
    destination: string,
    infoPath: string,
    requested: string,
  ): Promise<void> {
    try {
      await runtime.fs.rename(full, destination);
    } catch (error: unknown) {
      await this.renameFailure(
        runtime,
        error,
        infoPath,
        requested,
      );
    }
  }

  /** Maps cross-device and other rename failures. */
  private async renameFailure(
    runtime: Ro<Runtime>,
    error: unknown,
    infoPath: string,
    requested: string,
  ): Promise<never> {
    if (this.errors.code(error) !== 'EXDEV') {
      throw this.errors.from(error);
    }
    await TrashFindEntry.removeInfo(runtime, infoPath);
    throw new FsError(`Cannot trash across filesystems: "${requested}".`, 'cross-device');
  }

  /** Writes the `.trashinfo` record for one trashed entry. */
  private async writeInfo(
    runtime: Ro<Runtime>,
    infoPath: string,
    full: string,
  ): Promise<void> {
    const deleted: string = new Date(runtime.now()).toISOString();
    const body: string = `[Trash Info]\nPath=${encodeURIComponent(full)}\nDeletionDate=${deleted}\n`;
    try {
      await runtime.fs.writeFile(
        infoPath,
        body,
        { mode: TRASH_INFO_MODE },
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
