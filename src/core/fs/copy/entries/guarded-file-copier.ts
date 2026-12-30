import { constants as fsConstants, type Stats } from 'node:fs';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { DestinationServices as CopyDestinationServices } from '@/core/fs/copy/policy/destination-services.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileJob } from '@/core/fs/copy/entries/file-job.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';

const EXCLUSIVE_COPY_FLAGS: number = fsConstants.COPYFILE_EXCL;

const OVERWRITE_COPY_FLAGS: number = 0;

/**
 * Copies regular files with no-clobber, symlink, identity, and preserve guards.
 */
export class GuardedFileCopier {
  private readonly dependencies: Ro<GuardedFileCopierDependencies>;

  private readonly exclusiveFlags: number = EXCLUSIVE_COPY_FLAGS;

  /**
   * Creates the guarded file copier instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<GuardedFileCopierDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Copies the file.
   *
   * @param job The job input.
   * @returns The resulting value.
   */
  public async copyFile(job: Ro<FileJob>): Promise<number> {
    if (!job.stats.isFile()) {
      throw new FsError(`"${job.src}" is not a regular file or directory.`, 'unsupported');
    }
    const existing: Stats | undefined = await this.dependencies.optionalLstat.read(
      job.dest,
      job.limit,
    );
    if (this.dependencies.policy.skipNoClobber(job.options, existing)) {
      return CollectionSizes.empty;
    }
    this.dependencies.policy.assertNotSymlink(job.dest, existing);
    this.dependencies.policy.assertDistinctFiles(
      job.src,
      job.stats,
      existing,
    );
    await this.dependencies.ensureParent.ensureParent(job.dest, job.limit);
    return await this.copyContent(job);
  }

  /**
   * Copies the content.
   *
   * @param job The job input.
   * @returns The resulting value.
   */
  private async copyContent(job: Ro<FileJob>): Promise<number> {
    try {
      await job.limit.run(async (): Promise<void> => {
        await this.dependencies.runtime.fs.copyFile(
          job.src,
          job.dest,
          this.copyFlags(job),
        );
      });
    } catch (error: unknown) {
      return this.handleCopyError(job, error);
    }
    if (job.options.preserve ?? false) {
      await this.dependencies.preserver.preserve(
        job.dest,
        job.stats,
        job.limit,
      );
    }
    return CollectionSizes.single;
  }

  /**
   * Copies the flags.
   *
   * @param job The job input.
   * @returns The resulting value.
   */
  private copyFlags(job: Ro<FileJob>): number {
    if (job.options.noClobber ?? false) {
      return this.exclusiveFlags;
    }
    return OVERWRITE_COPY_FLAGS;
  }

  /**
   * Handles the copy error.
   *
   * @param job The job input.
   * @param error The error input.
   * @returns The resulting value.
   */
  private handleCopyError(job: Ro<FileJob>, error: unknown): number {
    if (!(job.options.noClobber ?? false) || this.dependencies.errors.code(error) !== 'EEXIST') {
      throw this.dependencies.errors.from(error);
    }
    job.options.onSkip?.();
    return CollectionSizes.empty;
  }
}

/**
 * Collaborators required by the guarded file copier.
 */
interface GuardedFileCopierDependencies extends CopyDestinationServices {
  readonly ensureParent: Ro<RuntimeParentDirectoryEnsurer>;
  readonly errors: Ro<ErrorNormalizer>;
}
