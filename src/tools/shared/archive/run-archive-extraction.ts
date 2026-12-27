import type { ArchiveExtractionRunning } from './archive-extraction-running.js';
import type { ArchivePlan } from './archive-plan.js';
import { ArchivePlanPermissionChecker } from './assert-archive-plan.js';
import { DeepestDirectoryPlanSelector } from './final-directory-plans.js';
import { DirectoryHandleModeChanger } from '@/core/fs/mode/chmod-directory-no-follow.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ExtractionRun } from './extraction-run.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { PosixFileModeCodec } from '@/core/fs/mode/posix-file-mode-codec.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SymlinkCollisionChecker } from './assert-archive-symlink-plan.js';

/** Runs planned archive extraction with bulk permission checks and mode fixups. */
export class PlannedExtractionRunner implements ArchiveExtractionRunning {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly directories: DeepestDirectoryPlanSelector = new DeepestDirectoryPlanSelector();

  private readonly links: SymlinkCollisionChecker = new SymlinkCollisionChecker();

  private readonly plans: ArchivePlanPermissionChecker = new ArchivePlanPermissionChecker();

  private static async planAll<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
  ): Promise<TPlan[]> {
    return await ctx.tasks.map({
      items: run.sources,
      mapper: run.plan,
      signal: ctx.signal,
    });
  }

  public async run<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
  ): Promise<string[]> {
    const planned: TPlan[] = await PlannedExtractionRunner.planAll(ctx, run);
    await this.prepare(
      ctx,
      run,
      planned,
    );
    const names: string[] = await this.writeAll(
      ctx,
      run,
      planned,
    );
    await this.finishModes(
      ctx,
      run,
      planned,
    );
    return names;
  }

  private async applyModes<TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    planned: readonly TPlan[],
    modeOf: (item: TPlan) => number,
  ): Promise<void> {
    const changer: DirectoryHandleModeChanger = new DirectoryHandleModeChanger(
      ctx.runtime,
      new ErrnoErrorNormalizer(),
    );
    const codec: PosixFileModeCodec = new PosixFileModeCodec(ctx.runtime);
    const directories: TPlan[] = this.directories.select(planned);
    await ctx.tasks.eachSequential(directories, async (plan: TPlan): Promise<void> => {
      this.abort.check(ctx.signal);
      await changer.change(
        plan.target.full,
        codec.safeDirectoryMode(modeOf(plan)),
      );
    });
  }

  private async finishModes<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
    planned: readonly TPlan[],
  ): Promise<void> {
    if (typeof run.modeOf !== 'undefined') {
      await this.applyModes(
        ctx,
        planned,
        run.modeOf,
      );
    }
  }

  private async prepare<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
    planned: readonly ArchivePlan[],
  ): Promise<void> {
    this.abort.check(ctx.signal);
    this.links.check(planned);
    await this.plans.check(ctx.permission, planned, {
      boundary: run.root.full,
      target: run.root,
    });
    if (typeof run.prepare !== 'undefined') {
      await run.prepare();
    }
  }

  private async writeAll<TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
    planned: readonly TPlan[],
  ): Promise<string[]> {
    const names: string[] = [];
    await ctx.tasks.eachSequential(planned, async (item: TPlan): Promise<void> => {
      this.abort.check(ctx.signal);
      await run.write(item);
      names.push(run.nameOf(item));
    });
    return names;
  }
}
