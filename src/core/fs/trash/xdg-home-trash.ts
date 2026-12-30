import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Batch as TrashBatch } from '@/core/fs/trash/batch.js';
import { TrashEntryRecords } from '@/core/fs/trash/trash-entry-records.js';
import type { Paths as TrashPaths } from '@/core/fs/trash/paths.js';

const DATA_SEGMENTS: readonly string[] = ['.local', 'share'];

const TRASH_ROOT_NAME = 'Trash';

/**
 * XDG home-trash manager with unique names and explicit `.trashinfo` records.
 */
export class XdgHomeTrash {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly records: TrashEntryRecords;

  private readonly rootName: string = TRASH_ROOT_NAME;

  private readonly runtime: Ro<Runtime>;

  private readonly segments: readonly string[] = DATA_SEGMENTS;

  /**
   * Creates the xdg home trash instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.records = new TrashEntryRecords(runtime);
    this.runtime = runtime;
  }

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  public async prepare(ctx: Ro<RunContext>): Promise<TrashPaths> {
    const directories: TrashPaths = this.resolve();
    await ctx.permissionFor('fs_trash').assertTrusted([`${directories.root}/*`]);
    await this.ensureLayout(directories);
    return directories;
  }

  /**
   * Resolves the configured value.
   *
   * @returns The resulting value.
   */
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

  /**
   * Handles the trash operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param directories The directories input.
   * @returns The resulting value.
   */
  public async trash(
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ): Promise<string> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    await ctx.permissionFor('fs_trash').assert([{ boundary: target.full, target }]);
    const name: string = await this.records.availableName(
      directories.files,
      path.basename(target.full),
      SequenceIndexes.first,
    );
    const infoPath: string = path.join(directories.info, `${name}.trashinfo`);
    await this.records.write(infoPath, target.full);
    await this.rename(
      target.full,
      path.join(directories.files, name),
      infoPath,
      requested,
    );
    return requested;
  }

  /**
   * Handles the trash all operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Ensures the layout.
   *
   * @param directories The directories input.
   */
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

  /**
   * Handles the rename operation.
   *
   * @param full The full input.
   * @param destination The destination input.
   * @param infoPath The info path input.
   * @param requested The requested input.
   */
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

  /**
   * Handles the rename failure operation.
   *
   * @param error The error input.
   * @param infoPath The info path input.
   * @param requested The requested input.
   */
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
}
