import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SafeOutputWriterFactory } from '@/core/fs/output/safe-output-writer-factory.js';
import type { TrashMover } from './trash-mover.js';
import type { TrashPaths } from './trash-paths.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const TRASH_INFO_MODE = 0o600;

interface PreparedTrash {
  readonly full: string;
  readonly infoPath: string;
  readonly name: string;
}

/** Runtime-backed XDG trash mover with unique names and `.trashinfo` records. */
export class TrashPathMover extends RuntimeService implements TrashMover {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly writer: Ro<OutputWriter>;

  /** Creates a trash mover backed by the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.writer = new SafeOutputWriterFactory().create(runtime);
  }

  public async move(
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ): Promise<void> {
    const prepared: PreparedTrash = await this.prepare(
      ctx,
      requested,
      directories,
    );
    await this.writer.write(
      prepared.infoPath,
      Buffer.from(this.trashInfo(prepared.full)),
      { mode: TRASH_INFO_MODE },
    );
    try {
      await this.runtime.fs.rename(prepared.full, path.join(directories.files, prepared.name));
    } catch (error: unknown) {
      await this.handleRenameFailure(
        error,
        prepared.infoPath,
        requested,
      );
    }
  }

  private async handleRenameFailure(
    error: unknown,
    infoPath: string,
    requested: string,
  ): Promise<never> {
    if (this.errors.code(error) === 'EXDEV') {
      await this.runtime.fs.unlink(infoPath).catch((): undefined => NO_VALUE);
      throw new FsError(`Cannot trash across filesystems: "${requested}".`, 'cross-device');
    }
    throw this.errors.from(error);
  }

  private async prepare(
    ctx: Ro<RunContext>,
    requested: string,
    directories: Ro<TrashPaths>,
  ): Promise<PreparedTrash> {
    const target = await ctx.sandbox.resolveExisting(requested);
    ctx.sandbox.assertSafeToDelete(target.full);
    await ctx.permission.assert([{
      boundary: target.full,
      target,
    }]);
    const name: string = await this.uniqueName(
      directories.files,
      path.basename(target.full),
      ZERO,
    );
    return {
      full: target.full,
      infoPath: path.join(directories.info, `${name}.trashinfo`),
      name,
    };
  }

  private trashInfo(full: string): string {
    const encoded: string = encodeURIComponent(full);
    const deleted: string = new Date(this.runtime.now()).toISOString();
    return `[Trash Info]\nPath=${encoded}\nDeletionDate=${deleted}\n`;
  }

  private async uniqueName(dir: string, base: string, attempt: number): Promise<string> {
    const candidate: string = attempt === ZERO ? base : `${base}.${String(attempt)}`;
    try {
      await this.runtime.fs.lstat(path.join(dir, candidate));
    } catch {
      return candidate;
    }
    return await this.uniqueName(
      dir,
      base,
      attempt + ONE,
    );
  }
}
