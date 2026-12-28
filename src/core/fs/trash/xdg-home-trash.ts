import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TrashBatch } from './trash-batch.js';
import type { TrashManaging } from './trash-managing.js';
import type { TrashPaths } from './trash-paths.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DATA_SEGMENTS: readonly string[] = ['.local', 'share'];
const TRASH_INFO_MODE = 0o600;
const TRASH_ROOT_NAME = 'Trash';

/** XDG home-trash manager with unique names and explicit `.trashinfo` records. */
export class XdgHomeTrash implements TrashManaging {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly rootName: string = TRASH_ROOT_NAME;

  private readonly runtime: Ro<Runtime>;

  private readonly segments: readonly string[] = DATA_SEGMENTS;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public async prepare(ctx: Ro<RunContext>): Promise<TrashPaths> {
    const directories: TrashPaths = this.resolve();
    await ctx.permissionFor('fs_trash').assertTrusted([`${directories.root}/*`]);
    await this.ensureLayout(directories);
    return directories;
  }

  public resolve(): TrashPaths {
    const environment: Readonly<Record<string, string | undefined>> = this.runtime.env;
    const dataHome: string = environment.XDG_DATA_HOME ?? path.join(
      environment.HOME ?? this.runtime.homedir(),
      ...this.segments,
    );
    const root: string = path.join(dataHome, this.rootName);
    return {
      files: path.join(root, 'files'),
      info: path.join(root, 'info'),
      root,
    };
  }

  public async trash(
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ): Promise<string> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    await ctx.permissionFor('fs_trash').assert([{ boundary: target.full, target }]);
    const name: string = await this.availableName(
      directories.files,
      path.basename(target.full),
      ZERO,
    );
    const infoPath: string = path.join(directories.info, `${name}.trashinfo`);
    await this.writeInfo(infoPath, target.full);
    await this.rename(
      target.full,
      path.join(directories.files, name),
      infoPath,
      requested,
    );
    return requested;
  }

  public async trashAll(
    ctx: Ro<RunContext>,
    requested: readonly string[],
  ): Promise<TrashBatch> {
    const directories: TrashPaths = await this.prepare(ctx);
    const trashed: string[] = [];
    await ctx.tasks.eachSequential(requested, async (
      requestedPath: string,
    ): Promise<void> => {
      trashed.push(await this.trash(
        ctx,
        requestedPath,
        directories,
      ));
    });
    return { directories, trashed };
  }

  private async availableName(dir: string, base: string, suffix: number): Promise<string> {
    const candidate: string = suffix === ZERO ? base : `${base}.${String(suffix)}`;
    const exists: boolean = await this.runtime.fs.lstat(path.join(dir, candidate))
      .then((): boolean => true, (): boolean => false);
    if (!exists) {
      return candidate;
    }
    return await this.availableName(
      dir,
      base,
      suffix + ONE,
    );
  }

  private async ensureLayout(directories: Ro<TrashPaths>): Promise<void> {
    try {
      await Promise.all([directories.files, directories.info].map(
        async (target: string): Promise<void> => {
          await this.runtime.fs.mkdir(target, { recursive: true });
        },
      ));
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  private async rename(
    full: string,
    destination: string,
    infoPath: string,
    requested: string,
  ): Promise<void> {
    try {
      await this.runtime.fs.rename(full, destination);
    } catch (error: unknown) {
      await this.renameFailure(
        error,
        infoPath,
        requested,
      );
    }
  }

  private async renameFailure(
    error: unknown,
    infoPath: string,
    requested: string,
  ): Promise<never> {
    if (this.errors.code(error) !== 'EXDEV') {
      throw this.errors.from(error);
    }
    await this.runtime.fs.unlink(infoPath).catch((): undefined => NO_VALUE);
    throw new FsError(`Cannot trash across filesystems: "${requested}".`, 'cross-device');
  }

  private async writeInfo(infoPath: string, full: string): Promise<void> {
    const deleted: string = new Date(this.runtime.now()).toISOString();
    const body: string = `[Trash Info]\nPath=${encodeURIComponent(full)}\nDeletionDate=${deleted}\n`;
    try {
      await this.runtime.fs.writeFile(
        infoPath,
        body,
        { mode: TRASH_INFO_MODE },
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
