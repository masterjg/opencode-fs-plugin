
import type { Plan as ArchivePlan } from '@/core/archive/extraction/plan.js';
import {
  PlanPermissionChecker as ArchivePlanPermissionChecker,
} from '@/core/archive/checks/plan-permission-checker.js';
import { DeepestDirectoryPlanSelector } from '@/core/archive/extraction/deepest-directory-plan-selector.js';
import { DirectoryHandleModeChanger } from '@/core/fs/mode/directory-handle-mode-changer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Run as ExtractionRun } from '@/core/archive/extraction/run.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SymlinkCollisionChecker } from '@/core/archive/checks/symlink-collision-checker.js';

/**
 * Runs planned archive extraction with bulk permission checks and mode fixups.
 */
export class PlannedExtractionRunner {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly directories: DeepestDirectoryPlanSelector = new DeepestDirectoryPlanSelector();

  private readonly links: SymlinkCollisionChecker = new SymlinkCollisionChecker();

  private readonly plans: ArchivePlanPermissionChecker = new ArchivePlanPermissionChecker();

  /**
   * Handles the plan all operation.
   *
   * @param ctx The ctx input.
   * @param run The run input.
   * @returns The resulting value.
   */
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

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param run The run input.
   * @returns The resulting value.
   */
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
    if (typeof run.modeOf !== 'undefined') {
      await this.applyModes(
        ctx,
        planned,
        run.modeOf,
      );
    }
    return names;
  }

  /**
   * Applies the modes.
   *
   * @param ctx The ctx input.
   * @param planned The planned input.
   * @param modeOf The mode of input.
   */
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

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @param run The run input.
   * @param planned The planned input.
   */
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

  /**
   * Writes the all.
   *
   * @param ctx The ctx input.
   * @param run The run input.
   * @param planned The planned input.
   * @returns The resulting value.
   */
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
