import * as path from 'node:path';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { MvJob } from './mv-job.js';
import type { MvPlan } from './mv-plan.js';
import type { MvPlanner } from './mv-planner.js';
import type { MvSource } from './mv-source.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { Stats } from 'node:fs';
import type { SubpathChecker } from '@/core/fs/paths/subpath-checker.js';

/** Metadata-backed mv source collector and destination job planner. */
export class MvPlanBuilder implements MvPlanner {
  private readonly metadata: Ro<FileMetadataReader>;

  private readonly numbers: Ro<StatNumberConverter>;

  private readonly subpaths: Ro<SubpathChecker>;

  public constructor(
    metadata: Ro<FileMetadataReader>,
    numbers: Ro<StatNumberConverter>,
    subpaths: Ro<SubpathChecker>,
  ) {
    this.metadata = metadata;
    this.numbers = numbers;
    this.subpaths = subpaths;
  }

  private static async assertJobAccess(ctx: Ro<RunContext>, jobs: Ro<readonly MvJob[]>): Promise<void> {
    const entries: PermissionEntry[] = jobs.map((job: Ro<MvJob>): PermissionEntry => ({
      boundary: job.stats.isDirectory() ? job.target.full : path.dirname(job.target.full),
      target: job.target,
    }));
    await ctx.tasks.eachSequential(jobs, async (job: Ro<MvJob>): Promise<void> => {
      const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(job.destination);
      entries.push({
        boundary: path.dirname(target.full),
        target,
      });
    });
    await ctx.permission.assert(entries);
  }

  public async collect(
    ctx: Ro<RunContext>,
    requestedSources: readonly string[],
  ): Promise<MvSource[]> {
    const sources: MvSource[] = [];
    await ctx.tasks.eachSequential(requestedSources, async (requested: string): Promise<void> => {
      const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
      ctx.sandbox.assertSafeToDelete(target.full);
      const stats: Stats = await ctx.sandbox.lstat(target.full, requested);
      sources.push({
        referent: await this.metadata.symlinkReferent(ctx.sandbox, requested),
        requested,
        stats,
        target,
      });
    });
    return sources;
  }

  public async plan(
    ctx: Ro<RunContext>,
    sources: Ro<readonly MvSource[]>,
    destination: string,
  ): Promise<MvPlan> {
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
    const joinInto: boolean = await this.destinationDirectory(destTarget.full, sources.length)
      || sources.length > ONE;
    const jobs: MvJob[] = sources.map((source: Ro<MvSource>): MvJob => ({
      ...source,
      destination: joinInto
        ? path.join(destTarget.full, path.basename(path.resolve(source.requested)))
        : destTarget.full,
    }));
    await this.validateJobs(ctx, jobs);
    await MvPlanBuilder.assertJobAccess(ctx, jobs);
    return { jobs };
  }

  private async assertNotReferent(job: Ro<MvJob>): Promise<void> {
    const destinationStats: Stats | undefined = await this.metadata.optionalLstat(job.destination);
    const { referent } = job;
    if (typeof referent === 'undefined' || typeof destinationStats === 'undefined') {
      return;
    }
    if (!this.sameInode(
      destinationStats,
      referent.dev,
      referent.ino,
    )) {
      return;
    }
    throw new FsError(`"${job.requested}" refers to the destination file itself.`, 'invalid');
  }

  private async destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
    const stats = await this.metadata.optionalLstat(full);
    const directory: boolean = stats?.isDirectory() ?? false;
    if (sourceCount > ONE && !directory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    return directory;
  }

  private sameInode(stats: Ro<Stats>, dev: number, ino: number): boolean {
    return this.numbers.toNumber(stats.dev) === dev && this.numbers.toNumber(stats.ino) === ino;
  }

  private async validateJobs(ctx: Ro<RunContext>, jobs: Ro<readonly MvJob[]>): Promise<void> {
    await ctx.tasks.eachSequential(jobs, async (job: Ro<MvJob>): Promise<void> => {
      if (job.target.full === job.destination) {
        throw new FsError(`"${job.requested}" and destination are the same file.`, 'invalid');
      }
      if (job.stats.isDirectory() && this.subpaths.contains(job.target.full, job.destination)) {
        throw new FsError(`Cannot move a directory into itself: "${job.requested}".`, 'invalid');
      }
      await this.assertNotReferent(job);
    });
  }
}
