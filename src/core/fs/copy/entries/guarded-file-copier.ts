import { constants as fsConstants, type Stats } from 'node:fs';
import type { DestinationServices as CopyDestinationServices } from '../policy/destination-services.js';
import type { Normalizer as ErrorNormalizer } from '../../../support/errors/normalizer.js';
import type { FileJob } from './file-job.js';
import { FsError } from '../../../support/errors/fs-error.js';
import { ONE } from '../../../support/numbers/digits/one.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { RuntimeParentDirectoryEnsurer } from '../operations/runtime-parent-directory-ensurer.js';
import { ZERO } from '../../../support/numbers/digits/zero.js';

const EXCLUSIVE_COPY_FLAGS: number = fsConstants.COPYFILE_EXCL;

/** Copies regular files with no-clobber, symlink, identity, and preserve guards. */
export class GuardedFileCopier {
  private readonly dependencies: Ro<GuardedFileCopierDependencies>;

  private readonly exclusiveFlags: number = EXCLUSIVE_COPY_FLAGS;

  private readonly overwriteFlags: number = ZERO;

  public constructor(dependencies: Ro<GuardedFileCopierDependencies>) {
    this.dependencies = dependencies;
  }

  public async copyFile(job: Ro<FileJob>): Promise<number> {
    if (!job.stats.isFile()) {
      throw new FsError(`"${job.src}" is not a regular file or directory.`, 'unsupported');
    }
    const existing: Stats | undefined = await this.dependencies.optionalLstat.read(
      job.dest,
      job.limit,
    );
    if (this.dependencies.policy.skipNoClobber(job.options, existing)) {
      return ZERO;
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
    return ONE;
  }

  private copyFlags(job: Ro<FileJob>): number {
    if (job.options.noClobber ?? false) {
      return this.exclusiveFlags;
    }
    return this.overwriteFlags;
  }

  private handleCopyError(job: Ro<FileJob>, error: unknown): number {
    if (!(job.options.noClobber ?? false) || this.dependencies.errors.code(error) !== 'EEXIST') {
      throw this.dependencies.errors.from(error);
    }
    job.options.onSkip?.();
    return ZERO;
  }
}

/** Collaborators required by the guarded file copier. */
interface GuardedFileCopierDependencies extends CopyDestinationServices {
  readonly ensureParent: Ro<RuntimeParentDirectoryEnsurer>;
  readonly errors: Ro<ErrorNormalizer>;
}
