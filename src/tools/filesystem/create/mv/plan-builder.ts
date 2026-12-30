import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import type { MetadataCopyPlanValidator } from '@/core/fs/copy/entries/metadata-copy-plan-validator.js';
import type { Job as MvJob } from '@/tools/filesystem/create/mv/job.js';
import type { Plan as MvPlan } from '@/tools/filesystem/create/mv/plan.js';
import type { Source as MvSource } from '@/tools/filesystem/create/mv/source.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Metadata-backed mv source collector and destination job planner.
 */
export class PlanBuilder {
  private readonly dependencies: Ro<MvPlanBuilderDependencies>;

  /**
   * Creates the plan builder instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<MvPlanBuilderDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Asserts the job access.
   *
   * @param ctx The ctx input.
   * @param jobs The jobs input.
   */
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

  /**
   * Collects the configured value.
   *
   * @param ctx The ctx input.
   * @param requestedSources The requested sources input.
   * @returns The resulting value.
   */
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
        referent: await this.dependencies.metadata.symlinkReferent(ctx.sandbox, requested),
        requested,
        stats,
        target,
      });
    });
    return sources;
  }

  /**
   * Handles the plan operation.
   *
   * @param ctx The ctx input.
   * @param sources The sources input.
   * @param destination The destination input.
   * @returns The resulting value.
   */
  public async plan(
    ctx: Ro<RunContext>,
    sources: Ro<readonly MvSource[]>,
    destination: string,
  ): Promise<MvPlan> {
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
    const joinInto: boolean = await this.dependencies.support.destinationDirectory(destTarget.full, sources.length)
      || sources.length > CollectionSizes.single;
    const jobs: MvJob[] = sources.map((source: Ro<MvSource>): MvJob => ({
      ...source,
      destination: joinInto
        ? path.join(destTarget.full, path.basename(path.resolve(source.requested)))
        : destTarget.full,
    }));
    await this.validateJobs(ctx, jobs);
    await PlanBuilder.assertJobAccess(ctx, jobs);
    return { jobs };
  }

  /**
   * Asserts the not referent.
   *
   * @param job The job input.
   */
  private async assertNotReferent(job: Ro<MvJob>): Promise<void> {
    const destinationStats: Stats | undefined = await this.dependencies.metadata.optionalLstat(job.destination);
    const { referent } = job;
    if (typeof referent === 'undefined' || typeof destinationStats === 'undefined') {
      return;
    }
    if (!this.dependencies.support.sameInode(
      destinationStats,
      referent.dev,
      referent.ino,
    )) {
      return;
    }
    throw new FsError(`"${job.requested}" refers to the destination file itself.`, 'invalid');
  }

  /**
   * Validates the jobs.
   *
   * @param ctx The ctx input.
   * @param jobs The jobs input.
   */
  private async validateJobs(ctx: Ro<RunContext>, jobs: Ro<readonly MvJob[]>): Promise<void> {
    await ctx.tasks.eachSequential(jobs, async (job: Ro<MvJob>): Promise<void> => {
      if (job.target.full === job.destination) {
        throw new FsError(`"${job.requested}" and destination are the same file.`, 'invalid');
      }
      if (job.stats.isDirectory() && this.dependencies.subpaths.contains(job.target.full, job.destination)) {
        throw new FsError(`Cannot move a directory into itself: "${job.requested}".`, 'invalid');
      }
      await this.assertNotReferent(job);
    });
  }
}

/**
 * Collaborators used by the mv plan builder.
 */
interface MvPlanBuilderDependencies {
  readonly metadata: Ro<FileMetadataReader>;
  readonly subpaths: Ro<LexicalSubpathChecker>;
  readonly support: Ro<MetadataCopyPlanValidator>;
}
