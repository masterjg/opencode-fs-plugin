import * as path from 'node:path';
import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { Entry as CpEntry } from '@/tools/filesystem/create/cp/entry.js';
import type { ExecutionRequest as CpExecutionRequest } from '@/tools/filesystem/create/cp/execution-request.js';
import type { Flags as CpFlags } from '@/tools/filesystem/create/cp/flags.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import type { JobOutcome as CpJobOutcome } from '@/tools/filesystem/create/cp/job-outcome.js';
import type { Plan as CpPlan } from '@/tools/filesystem/create/cp/plan/plan.js';
import type { Source as CpSource } from '@/tools/filesystem/create/cp/source.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import type { MetadataCopyPlanValidator } from '@/core/fs/copy/entries/metadata-copy-plan-validator.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from '@/core/fs/copy/operations/tree-copier.js';

/**
 * Cp plan safety validator, permission requester, and copy executor.
 */
export class Executor {
  private readonly dependencies: Ro<CpPlanExecutorDependencies>;

  /**
   * Creates the executor instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<CpPlanExecutorDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the permission entries operation.
   *
   * @param ctx The ctx input.
   * @param flags The flags input.
   * @param plan The plan input.
   * @returns The resulting value.
   */
  private static async permissionEntries(
    ctx: Ro<RunContext>,
    flags: Ro<CpFlags>,
    plan: Ro<CpPlan>,
  ): Promise<PermissionEntry[]> {
    const entries: PermissionEntry[] = [];
    await ctx.tasks.eachSequential(plan.sources, async (source: Ro<CpSource>): Promise<void> => {
      const target = flags.dereference
        ? await ctx.sandbox.resolveFollow(source.requested)
        : await ctx.sandbox.resolveExisting(source.requested);
      entries.push({
        boundary: source.isDirectory ? target.full : path.dirname(target.full),
        target,
      });
    });
    for (const job of plan.jobs) {
      entries.push({
        boundary: path.dirname(job.destination.full),
        target: job.destination,
      });
    }
    return entries;
  }

  /**
   * Executes the configured value.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async execute(request: Ro<CpExecutionRequest>): Promise<CpJobOutcome[]> {
    const {
      ctx,
      flags,
      input,
      plan,
    } = request;
    await this.assertJobsSafe(ctx, plan.jobs);
    await ctx.permission.assert(await Executor.permissionEntries(
      ctx,
      flags,
      plan,
    ));
    return await this.copyJobs(
      ctx,
      input,
      flags,
      plan.jobs,
    );
  }

  /**
   * Asserts the jobs safe.
   *
   * @param ctx The ctx input.
   * @param jobs The jobs input.
   */
  private async assertJobsSafe(ctx: Ro<RunContext>, jobs: readonly CpEntry[]): Promise<void> {
    await ctx.tasks.eachSequential(jobs, async (job: Ro<CpEntry>): Promise<void> => {
      this.assertNotSelf(job);
      const destinationStats: Stats | undefined = await this.dependencies.metadata.optionalLstat(job.destination.full);
      if (typeof destinationStats === 'undefined') {
        return;
      }
      if (this.dependencies.support.sameInode(
        destinationStats,
        job.source.dev,
        job.source.ino,
      )) {
        throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
      }
      const { referent } = job.source;
      if (typeof referent !== 'undefined' && this.dependencies.support.sameInode(
        destinationStats,
        referent.dev,
        referent.ino,
      )) {
        throw new FsError(`"${job.source.requested}" refers to the destination file itself.`, 'invalid');
      }
    });
  }

  /**
   * Asserts the not self.
   *
   * @param job The job input.
   */
  private assertNotSelf(job: Ro<CpEntry>): void {
    if (job.source.full === job.destination.full) {
      throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
    }
    if (job.source.isDirectory && this.dependencies.subpaths.contains(job.source.full, job.destination.full)) {
      throw new FsError(`Cannot copy a directory into itself: "${job.source.requested}".`, 'invalid');
    }
  }

  /**
   * Copies the jobs.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param flags The flags input.
   * @param jobs The jobs input.
   * @returns The resulting value.
   */
  private async copyJobs(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    flags: Ro<CpFlags>,
    jobs: readonly CpEntry[],
  ): Promise<CpJobOutcome[]> {
    const limiter: Ro<CopyLimiter> = ctx.tasks.createLimiter();
    return await ctx.tasks.map({
      items: jobs,

      /**
       * Handles the mapper operation.
       *
       * @param job The job input.
       * @returns The resulting value.
       */
      mapper: async (job: Ro<CpEntry>): Promise<CpJobOutcome> => ({
        copied: await this.dependencies.copier.copyTree(
          job.source.full,
          job.destination.full,
          {
            concurrency: ctx.concurrency,
            dereference: flags.dereference,
            limiter,
            noClobber: input.noClobber ?? false,
            preserve: flags.preserve,
            recursive: flags.recursive,
            signal: ctx.signal,
            update: input.update ?? false,
          },
        ),
        job,
      }),
      signal: ctx.signal,
    });
  }
}

/**
 * Collaborators used by the cp plan executor.
 */
interface CpPlanExecutorDependencies {
  readonly copier: Ro<TreeCopier>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly subpaths: Ro<LexicalSubpathChecker>;
  readonly support: Ro<MetadataCopyPlanValidator>;
}
