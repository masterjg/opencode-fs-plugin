import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import type { CopyFallback as MvCopyFallback } from '@/tools/filesystem/create/mv/copy-fallback.js';
import type { Input as MvInput } from '@/tools/filesystem/create/mv/input.js';
import type { Job as MvJob } from '@/tools/filesystem/create/mv/job.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed mv path mover with no-clobber/update checks and fallback.
 */
export class PathMover extends RuntimeService {
  private readonly ensureParent: RuntimeParentDirectoryEnsurer;

  private readonly errors: Ro<ErrorNormalizer>;

  private readonly fallback: MvCopyFallback;

  private readonly metadata: Ro<FileMetadataReader>;

  /**
   * Creates the path mover instance.
   *
   * @param runtime The runtime input.
   * @param metadata The metadata input.
   * @param errors The errors input.
   * @param ensureParent The ensure parent input.
   * @param fallback The fallback input.
   */
  public constructor(
    runtime: Ro<Runtime>,
    metadata: Ro<FileMetadataReader>,
    errors: Ro<ErrorNormalizer>,
    ensureParent: RuntimeParentDirectoryEnsurer,
    fallback: MvCopyFallback,
  ) {
    super(runtime);
    this.ensureParent = ensureParent;
    this.errors = errors;
    this.fallback = fallback;
    this.metadata = metadata;
  }

  /**
   * Moves the all.
   *
   * @param ctx The ctx input.
   * @param jobs The jobs input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async moveAll(
    ctx: Ro<RunContext>,
    jobs: readonly Ro<MvJob>[],
    input: Ro<MvInput>,
  ): Promise<string[]> {
    const moved: string[] = [];
    await ctx.tasks.eachSequential(jobs, async (job: Ro<MvJob>): Promise<void> => {
      if (await this.moveOne(
        ctx,
        job,
        input,
      )) {
        moved.push(job.requested);
      }
    });
    return moved;
  }

  /**
   * Moves the one.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async moveOne(
    ctx: Ro<RunContext>,
    job: Ro<MvJob>,
    input: Ro<MvInput>,
  ): Promise<boolean> {
    const destinationStats: Stats | undefined = await this.metadata.optionalLstat(job.destination);
    if (typeof destinationStats !== 'undefined') {
      if (input.noClobber ?? false) {
        return false;
      }
      if ((input.update ?? false) && destinationStats.mtimeMs >= job.stats.mtimeMs) {
        return false;
      }
    }
    await this.ensureParent.ensureParent(job.destination);
    await this.transfer(
      ctx,
      job,
      input,
    );
    return true;
  }

  /**
   * Handles the transfer operation.
   *
   * @param ctx The ctx input.
   * @param job The job input.
   * @param input The input argument.
   */
  private async transfer(
    ctx: Ro<RunContext>,
    job: Ro<MvJob>,
    input: Ro<MvInput>,
  ): Promise<void> {
    try {
      await this.runtime.fs.rename(job.target.full, job.destination);
    } catch (error: unknown) {
      if (this.errors.code(error) !== 'EXDEV') {
        throw this.errors.from(error);
      }
      await this.fallback.move(
        ctx,
        job,
        input,
      );
    }
  }
}
