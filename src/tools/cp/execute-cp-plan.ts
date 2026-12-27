import * as path from 'node:path';
import type { CopyLimiter } from '@/core/fs/copy/copy-limiter.js';
import type { CpEntry } from './cp-entry.js';
import type { CpExecution } from './cp-execution.js';
import type { CpExecutionRequest } from './cp-execution-request.js';
import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpPlan } from './cp-plan.js';
import type { CpSource } from './cp-path.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { Stats } from 'node:fs';
import type { SubpathChecker } from '@/core/fs/paths/subpath-checker.js';
import type { TreeCopier } from '@/core/fs/copy/tree-copier.js';

/** Cp plan safety validator, permission requester, and copy executor. */
export class CpPlanExecutor implements CpExecution {
  private readonly copier: Ro<TreeCopier>;

  private readonly metadata: Ro<FileMetadataReader>;

  private readonly numbers: Ro<StatNumberConverter>;

  private readonly subpaths: Ro<SubpathChecker>;

  public constructor(
    metadata: Ro<FileMetadataReader>,
    numbers: Ro<StatNumberConverter>,
    subpaths: Ro<SubpathChecker>,
    copier: Ro<TreeCopier>,
  ) {
    this.copier = copier;
    this.metadata = metadata;
    this.numbers = numbers;
    this.subpaths = subpaths;
  }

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

  public async execute(request: Ro<CpExecutionRequest>): Promise<number[]> {
    const {
      ctx,
      flags,
      input,
      plan,
    } = request;
    await this.assertJobsSafe(ctx, plan.jobs);
    await ctx.permission.assert(await CpPlanExecutor.permissionEntries(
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

  private async assertJobsSafe(ctx: Ro<RunContext>, jobs: readonly CpEntry[]): Promise<void> {
    await ctx.tasks.eachSequential(jobs, async (job: Ro<CpEntry>): Promise<void> => {
      this.assertNotSelf(job);
      const destinationStats: Stats | undefined = await this.metadata.optionalLstat(job.destination.full);
      if (typeof destinationStats === 'undefined') {
        return;
      }
      if (this.sameInode(
        destinationStats,
        job.source.dev,
        job.source.ino,
      )) {
        throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
      }
      const { referent } = job.source;
      if (typeof referent !== 'undefined' && this.sameInode(
        destinationStats,
        referent.dev,
        referent.ino,
      )) {
        throw new FsError(`"${job.source.requested}" refers to the destination file itself.`, 'invalid');
      }
    });
  }

  private assertNotSelf(job: Ro<CpEntry>): void {
    if (job.source.full === job.destination.full) {
      throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
    }
    if (job.source.isDirectory && this.subpaths.contains(job.source.full, job.destination.full)) {
      throw new FsError(`Cannot copy a directory into itself: "${job.source.requested}".`, 'invalid');
    }
  }

  private async copyJobs(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    flags: Ro<CpFlags>,
    jobs: readonly CpEntry[],
  ): Promise<number[]> {
    const limiter: Ro<CopyLimiter> = ctx.tasks.createLimiter();
    return await ctx.tasks.map({
      items: jobs,
      mapper: async (job: Ro<CpEntry>): Promise<number> => await this.copier.copyTree(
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
      signal: ctx.signal,
    });
  }

  private sameInode(stats: Ro<Stats>, dev: number, ino: number): boolean {
    return this.numbers.toNumber(stats.dev) === dev && this.numbers.toNumber(stats.ino) === ino;
  }
}
